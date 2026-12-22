import logging
from html import escape

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.api.dependencies import get_current_user

from app.models.invoice import Invoice
from app.models.invoice_item import InvoiceItem
from app.models.purchase_order import PurchaseOrder
from app.models.purchase_order_item import PurchaseOrderItem
from app.models.goods_receipt import GoodsReceipt
from app.models.goods_receipt_item import GoodsReceiptItem
from app.models.supplier import Supplier
from app.models.financial_policy import FinancialPolicy
from app.models.discrepancy import Discrepancy
from app.models.approval import Approval
from app.models.reconciliation import Reconciliation
from app.models.notification import Notification
from app.models.system_setting import SystemSetting
from app.models.agent_execution import AgentExecution

from app.services.agent_coordinator import agent_coordinator
from app.services.agent_execution import agent_execution_service
from app.services.document_processing import document_processing_service
from app.services.audit_service import audit_service
from app.services.supplier_communication_service import (
    supplier_communication_service
)
from app.services.escalation_service import escalation_service


logger = logging.getLogger(__name__)

router = APIRouter(tags=["Autonomous Agent"])


# --------------------------------------------------
# EXTRACT EXISTING COHERE AI FRAUD ANALYSIS
# --------------------------------------------------

def extract_ai_fraud_result(document_extraction_result: dict) -> dict:
    """
    Extract the existing Cohere fraud analysis result.
    Supports the nested structure returned by document processing.
    """

    fraud_wrapper = (
        document_extraction_result.get("ai_fraud_analysis", {})
        if isinstance(document_extraction_result, dict)
        else {}
    )

    if not isinstance(fraud_wrapper, dict):
        return {
            "status": "unavailable",
            "fraud_suspected": False,
            "human_review_required": False,
            "automated_action_taken": False
        }

    fraud_analysis = fraud_wrapper.get(
        "ai_fraud_analysis",
        fraud_wrapper
    )

    if not isinstance(fraud_analysis, dict):
        fraud_analysis = {}

    return {
        "status": fraud_wrapper.get(
            "ai_fraud_analysis_status",
            "unavailable"
        ),
        **fraud_analysis,
        "automated_action_taken": False
    }


# --------------------------------------------------
# LIST AGENT EXECUTION RECORDS
# --------------------------------------------------

@router.get("/executions")
def get_agent_executions(
    invoice_id: int | None = Query(default=None, gt=0),
    agent_name: str | None = Query(default=None, min_length=1),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    query = db.query(AgentExecution)

    if invoice_id is not None:
        query = query.filter(
            AgentExecution.invoice_id == invoice_id
        )

    if agent_name:
        query = query.filter(
            AgentExecution.agent_name == agent_name
        )

    executions = query.order_by(
        AgentExecution.created_at.desc(),
        AgentExecution.id.desc()
    ).all()

    return {
        "total": len(executions),
        "executions": [
            {
                "id": execution.id,
                "agent_name": execution.agent_name,
                "task_type": execution.task_type,
                "invoice_id": execution.invoice_id,
                "execution_status": execution.execution_status,
                "input_data": execution.input_data,
                "output_data": execution.output_data,
                "reasoning_summary": execution.reasoning_summary,
                "error_message": execution.error_message,
                "started_at": execution.started_at,
                "completed_at": execution.completed_at,
                "created_at": execution.created_at
            }
            for execution in executions
        ]
    }


# --------------------------------------------------
# PROCESS INVOICE WITH AUTONOMOUS MULTI-AGENT SYSTEM
# --------------------------------------------------

@router.post("/process/{invoice_id}")
def process_invoice_with_agent(
    invoice_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    invoice = db.query(Invoice).filter(
        Invoice.id == invoice_id
    ).first()

    if not invoice:
        raise HTTPException(
            status_code=404,
            detail="Invoice not found."
        )

    if not invoice.purchase_order_id:
        raise HTTPException(
            status_code=400,
            detail="Invoice has no linked purchase order."
        )

    purchase_order = db.query(PurchaseOrder).filter(
        PurchaseOrder.id == invoice.purchase_order_id
    ).first()

    if not purchase_order:
        raise HTTPException(
            status_code=404,
            detail="Linked purchase order not found."
        )

    goods_receipt = db.query(GoodsReceipt).filter(
        GoodsReceipt.purchase_order_id == purchase_order.id
    ).order_by(GoodsReceipt.id.desc()).first()

    if not goods_receipt:
        raise HTTPException(
            status_code=404,
            detail="No goods receipt found for this purchase order."
        )

    supplier = db.query(Supplier).filter(
        Supplier.id == invoice.supplier_id
    ).first()

    if not supplier:
        raise HTTPException(
            status_code=404,
            detail="Invoice supplier not found."
        )

    invoice_items = db.query(InvoiceItem).filter(
        InvoiceItem.invoice_id == invoice.id
    ).all()

    purchase_order_items = db.query(PurchaseOrderItem).filter(
        PurchaseOrderItem.purchase_order_id == purchase_order.id
    ).all()

    receipt_items = db.query(GoodsReceiptItem).filter(
        GoodsReceiptItem.goods_receipt_id == goods_receipt.id
    ).all()

    po_items_by_id = {
        item.id: item for item in purchase_order_items
    }

    policies = db.query(FinancialPolicy).filter(
        FinancialPolicy.is_active.is_(True)
    ).all()

    existing_invoices = db.query(Invoice).filter(
        Invoice.supplier_id == invoice.supplier_id,
        Invoice.id != invoice.id
    ).all()

    threshold_setting = db.query(SystemSetting).filter(
        SystemSetting.setting_key == "decision_confidence_threshold"
    ).first()

    confidence_threshold = (
        float(threshold_setting.setting_value)
        if threshold_setting
        and threshold_setting.setting_value is not None
        else 0.85
    )

    if not 0 <= confidence_threshold <= 1:
        raise HTTPException(
            status_code=500,
            detail="Configured decision confidence threshold is invalid."
        )

    # --------------------------------------------------
    # PREPARE INVOICE DATA
    # --------------------------------------------------

    database_invoice_total = float(invoice.total_amount)

    invoice_data = {
        "id": invoice.id,
        "invoice_number": invoice.invoice_number,
        "supplier_id": invoice.supplier_id,
        "purchase_order_id": invoice.purchase_order_id,
        "document_path": invoice.document_path,
        "invoice_date": str(invoice.invoice_date),
        "currency": invoice.currency,
        "subtotal": float(invoice.subtotal),
        "tax_amount": float(invoice.tax_amount),
        "total_amount": database_invoice_total,
        "database_total_amount": database_invoice_total,
        "amount_source": "database",
        "document_identity_mismatch": False,
        "document_amount_mismatch": False,
        "document_extracted_total_amount": None,
        "items": [
            {
                "product_code": item.product_code,
                "quantity": float(item.quantity),
                "unit_price": float(item.unit_price),
                "line_total": float(item.line_total)
            }
            for item in invoice_items
        ]
    }

    purchase_order_data = {
        "id": purchase_order.id,
        "supplier_id": purchase_order.supplier_id,
        "total_amount": float(purchase_order.total_amount),
        "currency": purchase_order.currency,
        "items": [
            {
                "product_code": item.product_code,
                "quantity": float(item.quantity),
                "unit_price": float(item.unit_price),
                "line_total": float(item.line_total)
            }
            for item in purchase_order_items
        ]
    }

    goods_receipt_data = {
        "id": goods_receipt.id,
        "supplier_id": goods_receipt.supplier_id,
        "purchase_order_id": goods_receipt.purchase_order_id,
        "items": [
            {
                "product_code": (
                    po_items_by_id[item.purchase_order_item_id].product_code
                    if item.purchase_order_item_id in po_items_by_id
                    else None
                ),
                "accepted_quantity": float(item.accepted_quantity)
            }
            for item in receipt_items
        ]
    }

    policy_data = [
        {
            "policy_name": policy.policy_name,
            "is_active": policy.is_active,
            "policy_rules": policy.policy_rules or {}
        }
        for policy in policies
    ]

    existing_invoice_data = [
        {
            "id": item.id,
            "invoice_number": item.invoice_number,
            "supplier_id": item.supplier_id,
            "total_amount": float(item.total_amount)
        }
        for item in existing_invoices
    ]

    supplier_data = {
        "supplier_name": supplier.supplier_name,
        "supplier_code": supplier.supplier_code,
        "email": supplier.email,
        "tax_identification_number": supplier.tax_identification_number,
        "is_active": supplier.is_active
    }

    try:
        # --------------------------------------------------
        # 1. DOCUMENT EXTRACTION AGENT
        # --------------------------------------------------

        if invoice.document_path:
            document_extraction_result = (
                document_processing_service.process_document(
                    invoice.document_path
                )
            )

            document_status = (
                "completed"
                if document_extraction_result.get(
                    "processing_status"
                ) == "completed"
                else "failed"
            )

            document_reasoning = (
                "Document extraction completed. Extracted invoice "
                "information will be checked against the database "
                "invoice before being used for reconciliation."
                if document_status == "completed"
                else "Document extraction did not complete successfully."
            )

        else:
            document_extraction_result = {
                "processing_status": "skipped",
                "reason": "No document file is attached to this invoice."
            }

            document_status = "skipped"

            document_reasoning = (
                "Document extraction was skipped because no document "
                "file is attached."
            )

        document_execution = (
            agent_execution_service.record_execution(
                db=db,
                agent_name="Document Extraction Agent",
                task_type="document_extraction",
                invoice_id=invoice.id,
                input_data={
                    "document_path": invoice.document_path
                },
                output_data=document_extraction_result,
                reasoning_summary=document_reasoning,
                execution_status=document_status
            )
        )

        # --------------------------------------------------
        # EXTRACT EXISTING COHERE AI FRAUD ANALYSIS
        # --------------------------------------------------

        ai_fraud_analysis = extract_ai_fraud_result(
            document_extraction_result
        )

        ai_fraud_suspected = bool(
            ai_fraud_analysis.get("fraud_suspected", False)
        )

        ai_fraud_review_required = bool(
            ai_fraud_analysis.get("human_review_required", False)
        )

        ai_fraud_status = ai_fraud_analysis.get(
            "status",
            "unavailable"
        )

        logger.info(
            "AI fraud analysis for invoice ID %s: status=%s, "
            "fraud_suspected=%s, human_review_required=%s",
            invoice.id,
            ai_fraud_status,
            ai_fraud_suspected,
            ai_fraud_review_required
        )

        # --------------------------------------------------
        # 2. VERIFY DOCUMENT IDENTITY AND AMOUNT
        # --------------------------------------------------

        extracted_data = document_extraction_result.get(
            "extracted_data", {}
        ) or {}

        extracted_invoice_number = extracted_data.get(
            "invoice_number"
        )

        extracted_amount_applied = False
        extracted_total_amount = None

        document_identity_mismatch = False
        document_amount_mismatch = False

        invoice_number_matches = None

        document_verification_discrepancies = []

        extraction_completed = (
            document_extraction_result.get("processing_status")
            == "completed"
            and extracted_data.get("extraction_status")
            == "completed"
        )

        if extraction_completed:
            database_invoice_number = str(
                invoice.invoice_number or ""
            ).strip()

            extracted_invoice_number_clean = str(
                extracted_invoice_number or ""
            ).strip()

            invoice_number_matches = (
                bool(database_invoice_number)
                and bool(extracted_invoice_number_clean)
                and extracted_invoice_number_clean.casefold()
                == database_invoice_number.casefold()
            )

            document_identity_mismatch = not invoice_number_matches

            if document_identity_mismatch:
                if extracted_invoice_number_clean:
                    identity_description = (
                        "The invoice number extracted from the attached "
                        "document does not match the invoice number "
                        "stored in the database."
                    )
                else:
                    identity_description = (
                        "The invoice number could not be extracted from "
                        "the attached document. Document identity must "
                        "be verified manually."
                    )

                document_verification_discrepancies.append({
                    "type": "document_invoice_number_mismatch",
                    "severity": "high",
                    "description": identity_description,
                    "expected_value": database_invoice_number,
                    "actual_value": (
                        extracted_invoice_number_clean
                        if extracted_invoice_number_clean
                        else "Not extracted"
                    ),
                    "difference_amount": None,
                    "requires_human_review": True
                })

            # VERIFY DOCUMENT TOTAL

            raw_extracted_total = extracted_data.get(
                "total_amount"
            )

            if raw_extracted_total is not None:
                try:
                    extracted_total_amount = float(
                        raw_extracted_total
                    )

                    if extracted_total_amount < 0:
                        raise ValueError(
                            "Extracted invoice amount cannot be negative."
                        )

                    document_amount_mismatch = (
                        abs(
                            extracted_total_amount
                            - database_invoice_total
                        ) > 0.01
                    )

                    if document_amount_mismatch:
                        document_verification_discrepancies.append({
                            "type": "document_database_amount_mismatch",
                            "severity": "high",
                            "description": (
                                "The total amount extracted from the "
                                "attached invoice document differs from "
                                "the total amount stored in the database. "
                                "Automatic processing is blocked pending "
                                "human verification."
                            ),
                            "expected_value": database_invoice_total,
                            "actual_value": extracted_total_amount,
                            "difference_amount": round(
                                abs(
                                    extracted_total_amount
                                    - database_invoice_total
                                ),
                                2
                            ),
                            "requires_human_review": True
                        })

                except (TypeError, ValueError):
                    extracted_total_amount = None
                    document_amount_mismatch = True

                    document_verification_discrepancies.append({
                        "type": "invalid_document_invoice_amount",
                        "severity": "high",
                        "description": (
                            "The total amount extracted from the attached "
                            "invoice document is invalid and requires "
                            "manual verification."
                        ),
                        "expected_value": database_invoice_total,
                        "actual_value": str(raw_extracted_total),
                        "difference_amount": None,
                        "requires_human_review": True
                    })

            else:
                document_amount_mismatch = True

                document_verification_discrepancies.append({
                    "type": "document_invoice_amount_missing",
                    "severity": "high",
                    "description": (
                        "The invoice total could not be extracted from "
                        "the attached document. Manual verification "
                        "is required."
                    ),
                    "expected_value": database_invoice_total,
                    "actual_value": "Not extracted",
                    "difference_amount": None,
                    "requires_human_review": True
                })

            # ONLY ACCEPT A DOCUMENT AMOUNT AFTER BOTH CHECKS PASS

            if (
                not document_identity_mismatch
                and not document_amount_mismatch
                and extracted_total_amount is not None
            ):
                invoice_data["document_extracted_total_amount"] = (
                    extracted_total_amount
                )

                invoice_data["total_amount"] = database_invoice_total

                invoice_data["amount_source"] = (
                    "verified_invoice_document"
                )

                extracted_amount_applied = True

            elif extracted_total_amount is not None:
                invoice_data["document_extracted_total_amount"] = (
                    extracted_total_amount
                )

        # PASS DOCUMENT VERIFICATION FLAGS TO COORDINATOR

        invoice_data["document_identity_mismatch"] = (
            document_identity_mismatch
        )

        invoice_data["document_amount_mismatch"] = (
            document_amount_mismatch
        )

        invoice_data["document_extracted_total_amount"] = (
            extracted_total_amount
        )

        invoice_data["document_invoice_number"] = (
            extracted_invoice_number
        )

        invoice_data["invoice_number_matches"] = (
            invoice_number_matches
        )

        invoice_data["document_extraction_status"] = (
            document_extraction_result.get("processing_status")
        )

        if document_identity_mismatch or document_amount_mismatch:
            logger.warning(
                "Document verification failed for invoice ID %s. "
                "Identity mismatch: %s. Amount mismatch: %s.",
                invoice.id,
                document_identity_mismatch,
                document_amount_mismatch
            )

        # --------------------------------------------------
        # 3. COORDINATED SPECIALISED AGENT PROCESSING
        # --------------------------------------------------

        result = agent_coordinator.process(
            invoice=invoice_data,
            purchase_order=purchase_order_data,
            goods_receipt=goods_receipt_data,
            policies=policy_data,
            existing_invoices=existing_invoice_data,
            supplier=supplier_data,
            confidence_threshold=confidence_threshold,
            document_extraction_result=document_extraction_result
        )

        decision = result.get("decision_result", {})
        verification = result.get("verification_result", {})
        tax_validation = result.get("tax_validation_result", {})

        supplier_verification = result.get(
            "supplier_verification_result", {}
        )

        duplicate_result = result.get(
            "duplicate_detection_result", {}
        )

        matching = result.get("matching_result", {})
        risk = result.get("risk_assessment", {})
        policy = result.get("policy_result", {})
        resolution = result.get("resolution_result", {})
        workflow = result.get("workflow_result", {})

        detected_discrepancies = result.get(
            "discrepancy_result", []
        )

        if not isinstance(detected_discrepancies, list):
            detected_discrepancies = []

        # --------------------------------------------------
        # 4. ADD DOCUMENT VERIFICATION DISCREPANCIES
        # --------------------------------------------------

        for document_discrepancy in document_verification_discrepancies:
            already_present = any(
                item.get("type") == document_discrepancy.get("type")
                for item in detected_discrepancies
            )

            if not already_present:
                detected_discrepancies.append(
                    document_discrepancy
                )

        result["discrepancy_result"] = detected_discrepancies

        # --------------------------------------------------
        # 5. AUTONOMOUS INVESTIGATION EVIDENCE SAFEGUARD
        # --------------------------------------------------

        investigation_plan = result.get(
            "investigation_plan", {}
        ) or {}

        missing_evidence_items = investigation_plan.get(
            "missing_evidence_items", []
        ) or []

        evidence_verification_result = result.get(
            "evidence_verification_result", {}
        ) or {}

        evidence_verification_failed = (
            evidence_verification_result.get(
                "verification_status"
            ) != "verified"
        )

        document_verification_failed = (
            document_identity_mismatch
            or document_amount_mismatch
        )

        if document_verification_failed:
            document_review_reasons = []

            if document_identity_mismatch:
                document_review_reasons.append(
                    "The document invoice number is missing or does "
                    "not match the database invoice number."
                )

            if document_amount_mismatch:
                document_review_reasons.append(
                    "The document invoice amount is missing, invalid, "
                    "or differs from the database invoice amount."
                )

            document_review_reason = " ".join(
                document_review_reasons
            )

            evidence_verification_result = dict(
                evidence_verification_result
            )

            evidence_verification_result["verification_status"] = (
                "failed"
            )

            evidence_verification_result["resolution_accepted"] = (
                False
            )

            evidence_verification_result["document_verification"] = {
                "identity_mismatch": document_identity_mismatch,
                "amount_mismatch": document_amount_mismatch,
                "database_invoice_number": invoice.invoice_number,
                "document_invoice_number": extracted_invoice_number,
                "database_invoice_total": database_invoice_total,
                "document_extracted_total": extracted_total_amount
            }

            evidence_errors = evidence_verification_result.get(
                "errors", []
            )

            if not isinstance(evidence_errors, list):
                evidence_errors = [str(evidence_errors)]

            if document_review_reason not in evidence_errors:
                evidence_errors.append(document_review_reason)

            evidence_verification_result["errors"] = evidence_errors

            evidence_verification_failed = True

            decision = {
                "decision": "manual_review_required",
                "risk_level": "high",
                "automatic_resolution_allowed": False,
                "reason": document_review_reason,
                "actions": [
                    "verify_document_invoice_identity",
                    "verify_document_invoice_amount",
                    "obtain_correct_invoice_document",
                    "complete_manual_review"
                ],
                "supporting_evidence": [
                    item.get("type")
                    for item in document_verification_discrepancies
                ]
            }

            risk = dict(risk)

            risk["risk_level"] = "high"
            risk["human_review_required"] = True
            risk["document_verification_failed"] = True

            matching = dict(matching)

            matching["discrepancy_count"] = max(
                int(matching.get("discrepancy_count", 0) or 0),
                len(detected_discrepancies)
            )

            matching["matching_status"] = "discrepancy_detected"

            resolution = dict(resolution)

            resolution["resolution_status"] = (
                "manual_review_required"
            )

            resolution["automatic_resolution_allowed"] = False
            resolution["resolution_type"] = None
            resolution["adjusted_amount"] = None
            resolution["explanation"] = document_review_reason

            workflow = {
                "workflow_status": "under_review",
                "next_action": "verify_document_discrepancies",
                "assigned_to": "human_reviewer",
                "reason": document_review_reason
            }

            result["decision_result"] = decision
            result["risk_assessment"] = risk
            result["matching_result"] = matching
            result["resolution_result"] = resolution
            result["workflow_result"] = workflow
            result["evidence_verification_result"] = (
                evidence_verification_result
            )

        if (
            missing_evidence_items
            or evidence_verification_failed
            or ai_fraud_suspected
            or ai_fraud_review_required
        ):
            evidence_reason = (
                "Required investigation evidence is missing: "
                + ", ".join(missing_evidence_items)
                if missing_evidence_items
                else (
                    "Cohere AI fraud analysis flagged this invoice "
                    "for human review."
                    if ai_fraud_suspected or ai_fraud_review_required
                    else (
                        "Resolution could not be accepted because "
                        "supporting evidence verification failed."
                    )
                )
            )

            if document_verification_failed:
                evidence_reason = decision.get(
                    "reason", evidence_reason
                )

            decision = {
                "decision": "manual_review_required",
                "risk_level": "high",
                "automatic_resolution_allowed": False,
                "reason": evidence_reason,
                "actions": [
                    "obtain_missing_evidence",
                    "verify_resolution_evidence",
                    "complete_manual_review"
                ],
                "supporting_evidence": missing_evidence_items
            }

            workflow = {
                "workflow_status": "under_review",
                "next_action": "obtain_missing_evidence",
                "assigned_to": "human_reviewer",
                "reason": evidence_reason
            }

            result["decision_result"] = decision
            result["workflow_result"] = workflow

        # --------------------------------------------------
        # 6. VALIDATION AGENT
        # --------------------------------------------------

        validation_output = {
            "invoice_verification": verification,
            "tax_validation": tax_validation,
            "supplier_verification": supplier_verification,
            "policy_evaluation": policy,
            "investigation_plan": investigation_plan,
            "evidence_verification": evidence_verification_result,
            "reasoning_result": result.get("reasoning_result", {}),
            "document_verification_discrepancies": (
                document_verification_discrepancies
            )
        }

        validation_execution = (
            agent_execution_service.record_execution(
                db=db,
                agent_name="Validation Agent",
                task_type="invoice_validation",
                invoice_id=invoice.id,
                input_data={
                    "invoice": invoice_data,
                    "supplier": supplier_data,
                    "policies": policy_data
                },
                output_data=validation_output,
                reasoning_summary=(
                    "Validated invoice information, tax information, "
                    "supplier details, financial policies, document "
                    "identity, document amount and investigation "
                    "evidence requirements."
                ),
                execution_status="completed"
            )
        )

        # --------------------------------------------------
        # 7. FRAUD DETECTION AGENT
        # --------------------------------------------------

        fraud_output = {
            "duplicate_detection": duplicate_result,
            "risk_assessment": risk,
            "ai_fraud_analysis": ai_fraud_analysis,
            "ai_fraud_status": ai_fraud_status,
            "fraud_suspected": ai_fraud_suspected,
            "human_review_required": ai_fraud_review_required,
            "automated_action_taken": False,
            "document_verification_discrepancies": (
                document_verification_discrepancies
            )
        }

        fraud_execution = (
            agent_execution_service.record_execution(
                db=db,
                agent_name="Fraud Detection Agent",
                task_type="fraud_detection",
                invoice_id=invoice.id,
                input_data={
                    "invoice": invoice_data,
                    "existing_invoices": existing_invoice_data,
                    "detected_discrepancies": detected_discrepancies,
                    "document_extraction_result": (
                        document_extraction_result
                    )
                },
                output_data=fraud_output,
                reasoning_summary=(
                    "Evaluated possible duplicate invoices, detected "
                    "discrepancies, checked document identity and "
                    "amount consistency, assessed invoice risk, and "
                    "included the existing Cohere AI fraud analysis. "
                    "AI findings are advisory and do not independently "
                    "authorize financial actions."
                ),
                execution_status="completed"
            )
        )

        # --------------------------------------------------
        # 8. RECONCILIATION AGENT
        # --------------------------------------------------

        reconciliation_output = {
            "matching_result": matching,
            "discrepancies": detected_discrepancies,
            "document_verification_discrepancies": (
                document_verification_discrepancies
            )
        }

        reconciliation_execution = (
            agent_execution_service.record_execution(
                db=db,
                agent_name="Reconciliation Agent",
                task_type="invoice_reconciliation",
                invoice_id=invoice.id,
                input_data={
                    "invoice": invoice_data,
                    "purchase_order": purchase_order_data,
                    "goods_receipt": goods_receipt_data
                },
                output_data=reconciliation_output,
                reasoning_summary=(
                    "Compared invoice information against purchase "
                    "orders and goods receipts and checked document "
                    "identity and amount consistency."
                ),
                execution_status="completed"
            )
        )

        # --------------------------------------------------
        # 9. RESOLUTION AGENT
        # --------------------------------------------------

        resolution_output = {
            "decision": decision,
            "resolution": resolution,
            "workflow": workflow,
            "reasoning": result.get("reasoning_result", {}),
            "investigation_plan": investigation_plan,
            "evidence_verification": evidence_verification_result,
            "document_verification_discrepancies": (
                document_verification_discrepancies
            ),
            "ai_fraud_analysis": ai_fraud_analysis
        }

        resolution_execution = (
            agent_execution_service.record_execution(
                db=db,
                agent_name="Resolution Agent",
                task_type="invoice_resolution",
                invoice_id=invoice.id,
                input_data={
                    "invoice": invoice_data,
                    "discrepancies": detected_discrepancies,
                    "policy": policy,
                    "risk_assessment": risk,
                    "missing_evidence": missing_evidence_items,
                    "evidence_verification": evidence_verification_result,
                    "ai_fraud_analysis": ai_fraud_analysis
                },
                output_data=resolution_output,
                reasoning_summary=(
                    "Evaluated the processing decision, proposed "
                    "resolution and determined the next workflow action, "
                    "including document verification, AI fraud findings "
                    "and missing evidence safeguards."
                ),
                execution_status="completed"
            )
        )

        # --------------------------------------------------
        # 10. EVIDENCE VERIFICATION AGENT EXECUTION RECORD
        # --------------------------------------------------

        evidence_verification_execution = (
            agent_execution_service.record_execution(
                db=db,
                agent_name="Evidence-Based Resolution Verification Agent",
                task_type="resolution_evidence_verification",
                invoice_id=invoice.id,
                input_data={
                    "invoice": invoice_data,
                    "document_extraction_result": document_extraction_result,
                    "investigation_plan": investigation_plan,
                    "resolution": resolution,
                    "document_verification_discrepancies": (
                        document_verification_discrepancies
                    )
                },
                output_data=evidence_verification_result,
                reasoning_summary=(
                    "Checked whether the proposed invoice resolution "
                    "was supported by the required investigation evidence "
                    "and whether the attached document matched the "
                    "database invoice."
                ),
                execution_status=(
                    "completed"
                    if evidence_verification_result.get(
                        "verification_status"
                    ) == "verified"
                    else "failed"
                )
            )
        )

        # --------------------------------------------------
        # 11. DISCREPANCY PERSISTENCE
        # --------------------------------------------------

        persisted_discrepancy_ids = []
        persisted_discrepancies = []
        new_discrepancy_created = False

        for item in detected_discrepancies:
            discrepancy_type = str(
                item.get("type", "unknown_discrepancy")
            )

            description = str(
                item.get("description", "No description provided.")
            )

            existing_discrepancy = db.query(Discrepancy).filter(
                Discrepancy.invoice_id == invoice.id,
                Discrepancy.discrepancy_type == discrepancy_type,
                Discrepancy.description == description,
                Discrepancy.status == "open"
            ).first()

            discrepancy_values = {
                "severity": item.get("severity", "medium"),
                "expected_value": item.get("expected_value"),
                "actual_value": item.get("actual_value"),
                "difference_amount": item.get("difference_amount"),
                "evidence": item
            }

            if existing_discrepancy:
                for field, value in discrepancy_values.items():
                    setattr(existing_discrepancy, field, value)

                persisted_discrepancy_ids.append(
                    existing_discrepancy.id
                )

                persisted_discrepancies.append(
                    existing_discrepancy
                )

            else:
                discrepancy = Discrepancy(
                    invoice_id=invoice.id,
                    discrepancy_type=discrepancy_type,
                    description=description,
                    **discrepancy_values
                )

                db.add(discrepancy)
                db.flush()

                new_discrepancy_created = True

                persisted_discrepancy_ids.append(
                    discrepancy.id
                )

                persisted_discrepancies.append(
                    discrepancy
                )

        # --------------------------------------------------
        # 12. AUTONOMOUS ESCALATION INTELLIGENCE
        # --------------------------------------------------

        escalation_records = escalation_service.create_escalations(
            db=db,
            invoice_id=invoice.id,
            discrepancies=persisted_discrepancies
        )

        unique_escalations = {
            escalation.id: escalation
            for escalation in escalation_records
        }

        escalation_records = list(
            unique_escalations.values()
        )

        escalation_details = [
            {
                "id": escalation.id,
                "invoice_id": escalation.invoice_id,
                "discrepancy_id": escalation.discrepancy_id,
                "assigned_role": escalation.assigned_role,
                "assigned_to": escalation.assigned_to,
                "reason": escalation.reason,
                "priority": escalation.priority,
                "status": escalation.status,
                "created_at": (
                    escalation.created_at.isoformat()
                    if escalation.created_at
                    else None
                )
            }
            for escalation in escalation_records
        ]

        logger.info(
            "Processed %s unique escalation records for invoice ID %s.",
            len(escalation_records),
            invoice.id
        )

        # --------------------------------------------------
        # 13. CONTROLLED AUTONOMOUS EXECUTION SAFEGUARDS
        # --------------------------------------------------

        safe_to_process = all([
            not document_identity_mismatch,
            not document_amount_mismatch,
            not missing_evidence_items,
            evidence_verification_result.get(
                "verification_status"
            ) == "verified",
            evidence_verification_result.get(
                "resolution_accepted", False
            ),
            verification.get("is_valid", False),
            tax_validation.get("is_valid", False),
            supplier_verification.get("is_verified", False),
            not duplicate_result.get("duplicate_detected", False),
            not policy.get("requires_approval", False),
            not risk.get("human_review_required", False),
            not ai_fraud_suspected,
            not ai_fraud_review_required,
            matching.get("discrepancy_count", 0) == 0,
            len(detected_discrepancies) == 0,
            decision.get("automatic_resolution_allowed", False),
            resolution.get("resolution_status") == "matched"
        ])

        invoice.status = (
            "Ready for Processing"
            if safe_to_process
            else "Under Review"
        )

        # --------------------------------------------------
        # 14. HUMAN APPROVAL HANDLING
        # --------------------------------------------------

        approval_id = None

        if decision.get("decision") in [
            "human_approval_required",
            "manual_review_required"
        ]:
            existing_approval = db.query(Approval).filter(
                Approval.invoice_id == invoice.id,
                Approval.approval_status == "Pending"
            ).first()

            if existing_approval:
                approval_id = existing_approval.id

            else:
                approval = Approval(
                    invoice_id=invoice.id,
                    requested_by=current_user.id,
                    approver_id=None,
                    approval_type="Autonomous Agent Review",
                    approval_status="Pending",
                    decision_comment=decision.get("reason")
                )

                db.add(approval)
                db.flush()

                approval_id = approval.id

        # --------------------------------------------------
        # 15. RECONCILIATION PROPOSAL
        # --------------------------------------------------

        reconciliation_id = None

        resolution_type = resolution.get("resolution_type")
        resolution_explanation = resolution.get("explanation")

        if (
            resolution_type
            and resolution_explanation
            and not document_verification_failed
            and not ai_fraud_suspected
            and not ai_fraud_review_required
        ):
            existing_reconciliation = db.query(
                Reconciliation
            ).filter(
                Reconciliation.invoice_id == invoice.id,
                Reconciliation.resolution_type == resolution_type,
                Reconciliation.resolution_status == "Proposed"
            ).first()

            if existing_reconciliation:
                reconciliation_id = existing_reconciliation.id

            else:
                reconciliation = Reconciliation(
                    invoice_id=invoice.id,
                    discrepancy_id=(
                        persisted_discrepancy_ids[0]
                        if persisted_discrepancy_ids else None
                    ),
                    resolution_type=resolution_type,
                    resolution_status="Proposed",
                    original_amount=resolution.get("original_amount"),
                    adjusted_amount=resolution.get("adjusted_amount"),
                    explanation=resolution_explanation,
                    supporting_evidence={
                        "decision": decision,
                        "risk_assessment": risk,
                        "workflow": workflow,
                        "investigation_plan": investigation_plan,
                        "evidence_verification": evidence_verification_result,
                        "ai_fraud_analysis": ai_fraud_analysis,
                        "database_invoice_total": database_invoice_total,
                        "document_extracted_total": extracted_total_amount,
                        "extracted_amount_applied": extracted_amount_applied
                    },
                    resolved_by=None,
                    completed_at=None
                )

                db.add(reconciliation)
                db.flush()

                reconciliation_id = reconciliation.id

        # --------------------------------------------------
        # 16. NOTIFICATION
        # --------------------------------------------------

        notification = Notification(
            user_id=current_user.id,
            title=(
                "Invoice Ready for Processing"
                if safe_to_process
                else "Invoice Requires Review"
            ),
            message=(
                f"The autonomous agent processed invoice "
                f"{invoice.invoice_number}. "
                f"Decision: {decision.get('decision', 'unknown')}. "
                f"Invoice status: {invoice.status}. "
                + (
                    "Document verification failed. "
                    if document_verification_failed
                    else ""
                )
                + (
                    "AI fraud analysis flagged this invoice for human review. "
                    if ai_fraud_suspected or ai_fraud_review_required
                    else ""
                )
                + (
                    "Missing evidence: "
                    + ", ".join(missing_evidence_items)
                    if missing_evidence_items
                    else ""
                )
            ),
            notification_type="agent_processing",
            is_read=False,
            related_entity_type="invoice",
            related_entity_id=invoice.id
        )

        db.add(notification)
        db.flush()

        # --------------------------------------------------
        # 17. MAIN AUTONOMOUS AGENT EXECUTION RECORD
        # --------------------------------------------------

        reasoning_summary = (
            result.get("reasoning_result", {})
            .get(
                "reasoning_summary",
                "No reasoning summary available."
            )
        )

        if extracted_amount_applied:
            reasoning_summary += (
                " The document invoice number and amount were verified "
                "against the database invoice. The original database "
                "invoice amount was preserved."
            )

        if document_verification_failed:
            reasoning_summary += (
                " Automatic processing was blocked because document "
                "identity or amount verification failed. Human review "
                "is required."
            )

        if ai_fraud_suspected or ai_fraud_review_required:
            reasoning_summary += (
                " Cohere AI fraud analysis flagged this invoice for "
                "human review. Automatic processing was blocked. "
                "The AI finding remains advisory and requires human "
                "assessment."
            )

        if missing_evidence_items:
            reasoning_summary += (
                " Automatic processing was blocked because "
                "required investigation evidence is missing: "
                + ", ".join(missing_evidence_items)
            )

        if evidence_verification_failed:
            reasoning_summary += (
                " Resolution acceptance was blocked because "
                "supporting evidence verification did not pass."
            )

        if escalation_records:
            reasoning_summary += (
                f" Autonomous escalation intelligence processed "
                f"{len(escalation_records)} unique escalation record(s) "
                "and routed issues to the appropriate officer roles."
            )

        execution = agent_execution_service.record_execution(
            db=db,
            agent_name="LedgerLift Autonomous Invoice Agent",
            task_type="invoice_processing",
            invoice_id=invoice.id,
            input_data={
                "invoice": invoice_data,
                "purchase_order": purchase_order_data,
                "goods_receipt": goods_receipt_data,
                "policies": policy_data,
                "supplier": supplier_data,
                "document_extraction_result": document_extraction_result,
                "confidence_threshold": confidence_threshold
            },
            output_data={
                "specialised_agents": {
                    "document_extraction": document_execution.id,
                    "validation": validation_execution.id,
                    "fraud_detection": fraud_execution.id,
                    "reconciliation": reconciliation_execution.id,
                    "resolution": resolution_execution.id,
                    "evidence_verification": evidence_verification_execution.id
                },
                "processing_result": result,
                "investigation_plan": investigation_plan,
                "evidence_verification": evidence_verification_result,
                "missing_evidence": missing_evidence_items,
                "automatic_processing_allowed": safe_to_process,
                "ai_fraud_analysis": ai_fraud_analysis,
                "ai_fraud_status": ai_fraud_status,
                "fraud_suspected": ai_fraud_suspected,
                "ai_fraud_human_review_required": (
                    ai_fraud_review_required
                ),
                "document_verification": {
                    "identity_mismatch": document_identity_mismatch,
                    "amount_mismatch": document_amount_mismatch,
                    "invoice_number_matches": invoice_number_matches,
                    "database_invoice_number": invoice.invoice_number,
                    "document_invoice_number": extracted_invoice_number,
                    "database_invoice_total": database_invoice_total,
                    "document_extracted_total": extracted_total_amount,
                    "discrepancies": document_verification_discrepancies
                },
                "amount_comparison": {
                    "database_invoice_total": database_invoice_total,
                    "document_extracted_total": extracted_total_amount,
                    "extracted_amount_applied": extracted_amount_applied,
                    "amount_used_for_processing": invoice_data["total_amount"]
                },
                "escalation_intelligence": {
                    "total_escalations": len(escalation_details),
                    "escalations": escalation_details
                }
            },
            reasoning_summary=reasoning_summary,
            execution_status="completed"
        )

        # --------------------------------------------------
        # 18. AUDIT RECORD
        # --------------------------------------------------

        audit_service.record_action(
            db=db,
            user_id=current_user.id,
            action="invoice_agent_processed",
            entity_type="invoice",
            entity_id=invoice.id,
            description=(
                "Autonomous multi-agent invoice processing completed. "
                f"Decision: {decision.get('decision')}."
            ),
            previous_values={
                "invoice_status": invoice.status,
                "database_invoice_total": database_invoice_total
            },
            new_values={
                "invoice_status": invoice.status,
                "execution_id": execution.id,
                "specialised_agent_execution_ids": [
                    document_execution.id,
                    validation_execution.id,
                    fraud_execution.id,
                    reconciliation_execution.id,
                    resolution_execution.id,
                    evidence_verification_execution.id
                ],
                "decision": decision.get("decision"),
                "risk_level": risk.get("risk_level"),
                "confidence_threshold": confidence_threshold,
                "automatic_processing_allowed": safe_to_process,
                "missing_evidence": missing_evidence_items,
                "ai_fraud_status": ai_fraud_status,
                "ai_fraud_suspected": ai_fraud_suspected,
                "ai_fraud_human_review_required": (
                    ai_fraud_review_required
                ),
                "evidence_verification_status": (
                    evidence_verification_result.get(
                        "verification_status"
                    )
                ),
                "document_identity_mismatch": document_identity_mismatch,
                "document_amount_mismatch": document_amount_mismatch,
                "database_invoice_total": database_invoice_total,
                "document_extracted_total": extracted_total_amount,
                "extracted_amount_applied": extracted_amount_applied,
                "approval_id": approval_id,
                "reconciliation_id": reconciliation_id,
                "notification_id": notification.id,
                "discrepancy_ids": persisted_discrepancy_ids,
                "escalation_ids": [
                    escalation.id
                    for escalation in escalation_records
                ],
                "escalation_count": len(escalation_records),
                "escalation_roles": list({
                    escalation.assigned_role
                    for escalation in escalation_records
                })
            }
        )

        db.commit()

        # --------------------------------------------------
        # 19. AUTOMATIC SUPPLIER CLARIFICATION EMAIL
        # --------------------------------------------------

        supplier_email_result = None

        if (
            new_discrepancy_created
            and detected_discrepancies
            and supplier.is_active
            and supplier.email
        ):
            try:
                invoice_number = str(invoice.invoice_number)
                supplier_name = str(supplier.supplier_name)

                plain_details = "\n".join(
                    (
                        f"- {item.get('type', 'Discrepancy')}: "
                        f"{item.get('description', 'Please review this discrepancy.')}"
                    )
                    for item in detected_discrepancies
                )

                html_details = "".join(
                    (
                        f"<li><strong>{escape(str(item.get('type', 'Discrepancy')))}</strong>: "
                        f"{escape(str(item.get('description', 'Please review this discrepancy.')))}</li>"
                    )
                    for item in detected_discrepancies
                )

                supplier_email_result = (
                    supplier_communication_service.send_supplier_email(
                        db=db,
                        supplier_id=supplier.id,
                        subject=(
                            f"Clarification Requested for Invoice "
                            f"{invoice_number} - LedgerLift"
                        ),
                        html_content=(
                            "<html><body>"
                            f"<p>Dear {escape(supplier_name)},</p>"
                            f"<p>During our review of invoice "
                            f"<strong>{escape(invoice_number)}</strong>, "
                            "we identified the following item(s) that "
                            "require clarification:</p>"
                            f"<ul>{html_details}</ul>"
                            "<p>Please review these items and reply with "
                            "your clarification or supporting documents.</p>"
                            "<p>Regards,<br>LedgerLift Finance Team</p>"
                            "</body></html>"
                        ),
                        text_content=(
                            f"Dear {supplier_name},\n\n"
                            f"We identified items requiring clarification "
                            f"on invoice {invoice_number}:\n"
                            f"{plain_details}\n\n"
                            "Please reply with your clarification or "
                            "supporting documents.\n\n"
                            "Regards,\nLedgerLift Finance Team"
                        )
                    )
                )

            except Exception:
                logger.exception(
                    "Automatic supplier clarification email failed "
                    "for invoice ID %s",
                    invoice.id
                )

        # --------------------------------------------------
        # 20. PROCESSING RESPONSE
        # --------------------------------------------------

        return {
            "message": "Multi-agent invoice processing completed.",
            "processed_by": current_user.id,
            "execution_id": execution.id,
            "invoice_status": invoice.status,
            "automatic_processing_allowed": safe_to_process,
            "approval_id": approval_id,
            "reconciliation_id": reconciliation_id,
            "notification_id": notification.id,
            "saved_discrepancies": len(persisted_discrepancy_ids),
            "discrepancy_ids": persisted_discrepancy_ids,
            "confidence_threshold": confidence_threshold,
            "missing_evidence": missing_evidence_items,
            "investigation_required": bool(
                missing_evidence_items
                or evidence_verification_failed
                or document_verification_failed
                or ai_fraud_suspected
                or ai_fraud_review_required
            ),
            "ai_fraud_analysis": ai_fraud_analysis,
            "ai_fraud_status": ai_fraud_status,
            "fraud_suspected": ai_fraud_suspected,
            "ai_fraud_human_review_required": (
                ai_fraud_review_required
            ),
            "document_verification": {
                "identity_mismatch": document_identity_mismatch,
                "amount_mismatch": document_amount_mismatch,
                "invoice_number_matches": invoice_number_matches,
                "database_invoice_number": invoice.invoice_number,
                "document_invoice_number": extracted_invoice_number,
                "database_invoice_total": database_invoice_total,
                "document_extracted_total": extracted_total_amount,
                "discrepancies": document_verification_discrepancies
            },
            "amount_comparison": {
                "database_invoice_total": database_invoice_total,
                "document_extracted_total": extracted_total_amount,
                "extracted_amount_applied": extracted_amount_applied,
                "amount_used_for_processing": invoice_data["total_amount"]
            },
            "evidence_verification": evidence_verification_result,
            "escalation_intelligence": {
                "total_escalations": len(escalation_details),
                "escalations": escalation_details
            },
            "specialised_agents": {
                "document_extraction": {
                    "execution_id": document_execution.id,
                    "status": document_status,
                    "result": document_extraction_result
                },
                "validation": {
                    "execution_id": validation_execution.id,
                    "status": "completed"
                },
                "fraud_detection": {
                    "execution_id": fraud_execution.id,
                    "status": "completed",
                    "result": fraud_output
                },
                "reconciliation": {
                    "execution_id": reconciliation_execution.id,
                    "status": "completed"
                },
                "resolution": {
                    "execution_id": resolution_execution.id,
                    "status": "completed"
                },
                "evidence_verification": {
                    "execution_id": evidence_verification_execution.id,
                    "status": (
                        evidence_verification_result.get(
                            "verification_status",
                            "failed"
                        )
                    ),
                    "result": evidence_verification_result
                }
            },
            "supplier_email_sent": bool(supplier_email_result),
            "supplier_email_result": supplier_email_result,
            "result": result
        }

    except Exception as error:
        db.rollback()

        logger.exception(
            "Multi-agent invoice processing failed for invoice ID %s",
            invoice_id
        )

        raise HTTPException(
            status_code=500,
            detail=f"Agent processing failed: {str(error)}"
        )