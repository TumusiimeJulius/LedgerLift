
from app.services.invoice_verification import invoice_verification_service
from app.services.tax_validation import tax_validation_service
from app.services.supplier_verification import supplier_verification_service
from app.services.duplicate_detection import duplicate_detection_service
from app.services.risk_assessment import risk_assessment_service
from app.services.three_way_matching import three_way_matching_service
from app.services.discrepancy_detection import discrepancy_detection_service
from app.services.policy_engine import policy_engine
from app.services.decision_engine import decision_engine
from app.services.reconciliation_engine import reconciliation_engine
from app.services.workflow_engine import workflow_engine
from app.services.reasoning_engine import reasoning_engine
from app.services.agent_orchestrator import agent_orchestrator

from app.services.ai_resolution_recommendations import (
    ai_resolution_recommendations_service
)

from app.services.ai_anomaly_detection import (
    ai_anomaly_detection_service
)


class AgentCoordinator:

    @staticmethod
    def remove_duplicate_discrepancies(discrepancies: list) -> list:
        unique_discrepancies = []
        seen = set()

        for discrepancy in discrepancies:
            key = (
                discrepancy.get("type"),
                discrepancy.get("product_code"),
                discrepancy.get("expected_value"),
                discrepancy.get("actual_value"),
                discrepancy.get("description")
            )

            if key not in seen:
                seen.add(key)
                unique_discrepancies.append(discrepancy)

        return unique_discrepancies

    @staticmethod
    def detect_document_amount_mismatch(invoice: dict) -> dict | None:
        """
        Compare the extracted document amount against the original
        database invoice amount.

        This method never modifies the database invoice record.
        """

        document_amount = invoice.get(
            "document_extracted_total_amount"
        )

        database_amount = invoice.get(
            "database_total_amount"
        )

        if database_amount is None:
            database_amount = invoice.get("total_amount")

        if document_amount is None or database_amount is None:
            return None

        try:
            document_amount = float(document_amount)
            database_amount = float(database_amount)
        except (TypeError, ValueError):
            return {
                "type": "document_amount_validation_error",
                "severity": "high",
                "description": (
                    "The extracted document amount or database "
                    "invoice amount is not a valid number."
                ),
                "expected_value": database_amount,
                "actual_value": document_amount,
                "requires_human_review": True
            }

        difference = abs(document_amount - database_amount)

        if difference <= 0.01:
            return None

        return {
            "type": "document_database_amount_mismatch",
            "severity": "high",
            "description": (
                "The total amount extracted from the invoice document "
                "does not match the total amount stored in the database. "
                "Human verification is required before processing."
            ),
            "expected_value": database_amount,
            "actual_value": document_amount,
            "difference_amount": difference,
            "database_invoice_amount": database_amount,
            "document_extracted_amount": document_amount,
            "currency": invoice.get("currency"),
            "requires_human_review": True
        }

    @staticmethod
    def send_agent_message(
        communication_log: list,
        sender: str,
        recipient: str,
        message_type: str,
        findings: dict
    ) -> dict:

        message = {
            "message_id": len(communication_log) + 1,
            "sender": sender,
            "recipient": recipient,
            "message_type": message_type,
            "findings": findings
        }

        communication_log.append(message)
        return message

    @staticmethod
    def create_investigation_plan(
        invoice: dict,
        purchase_order: dict,
        goods_receipt: dict,
        policies: list,
        existing_invoices: list,
        supplier: dict,
        document_extraction_result: dict | None = None
    ) -> dict:

        evidence = []

        def add_evidence(
            evidence_type: str,
            source: str,
            available: bool,
            reason: str,
            priority: str,
            record_count: int = 0
        ):
            evidence.append({
                "evidence_type": evidence_type,
                "source": source,
                "availability": (
                    "available" if available else "missing"
                ),
                "required": True,
                "investigation_priority": priority,
                "record_count": record_count,
                "reason": reason
            })

        extraction_result = document_extraction_result or {}

        extracted_data = extraction_result.get(
            "extracted_data", {}
        )

        if not isinstance(extracted_data, dict):
            extracted_data = {}

        meaningful_invoice_fields = {
            "invoice_number",
            "invoice_date",
            "due_date",
            "total_amount",
            "currency",
            "supplier_name",
            "supplier_id",
            "tax_amount",
            "vat_amount"
        }

        extracted_invoice_fields = [
            field
            for field in meaningful_invoice_fields
            if extracted_data.get(field) not in (None, "")
        ]

        extraction_completed = (
            extraction_result.get("processing_status") == "completed"
            and extracted_data.get("extraction_status") == "completed"
            and bool(extracted_invoice_fields)
        )

        database_invoice_number = str(
            invoice.get("invoice_number") or ""
        ).strip().upper()

        document_invoice_number = str(
            extracted_data.get("invoice_number") or ""
        ).strip().upper()

        invoice_number_matches = (
            bool(database_invoice_number)
            and bool(document_invoice_number)
            and database_invoice_number == document_invoice_number
        )

        document_amount_matches = False

        extracted_document_amount = extracted_data.get("total_amount")

        database_invoice_amount = invoice.get(
            "database_total_amount",
            invoice.get("total_amount")
        )

        if (
            extracted_document_amount is not None
            and database_invoice_amount is not None
        ):
            try:
                document_amount_matches = (
                    abs(
                        float(extracted_document_amount)
                        - float(database_invoice_amount)
                    ) <= 0.01
                )
            except (TypeError, ValueError):
                document_amount_matches = False

        document_identity_mismatch = bool(
            invoice.get("document_identity_mismatch", False)
            or (
                extraction_completed
                and not invoice_number_matches
            )
        )

        document_amount_mismatch = bool(
            invoice.get("document_amount_mismatch", False)
            or (
                extraction_completed
                and extracted_document_amount is not None
                and not document_amount_matches
            )
        )

        invoice_document_available = (
            bool(invoice.get("document_path"))
            and extraction_completed
            and invoice_number_matches
            and document_amount_matches
            and not document_identity_mismatch
            and not document_amount_mismatch
        )

        if not invoice.get("document_path"):
            document_reason = (
                "No invoice document attachment was identified."
            )

        elif not extraction_completed:
            document_reason = (
                "A document is attached, but invoice data could not "
                "be successfully extracted. The document cannot "
                "yet be accepted as supporting invoice evidence."
            )

        elif not invoice_number_matches:
            document_reason = (
                "The invoice number extracted from the document "
                "does not match the database invoice number. "
                "Human verification is required."
            )

        elif not document_amount_matches:
            document_reason = (
                "The invoice amount extracted from the document "
                "does not match the database invoice amount. "
                "Human verification is required."
            )

        elif document_identity_mismatch or document_amount_mismatch:
            document_reason = (
                "Document verification failed. Human review is required."
            )

        else:
            document_reason = (
                "Invoice document successfully extracted and verified. "
                "Extracted invoice fields: "
                + ", ".join(sorted(extracted_invoice_fields))
            )

        add_evidence(
            "Invoice document",
            "Uploaded invoice attachment and extraction result",
            invoice_document_available,
            document_reason,
            "high",
            1 if invoice_document_available else 0
        )

        add_evidence(
            "Invoice record and line items",
            "Invoice database record",
            bool(invoice) and bool(
                invoice.get("items") or invoice.get("line_items")
            ),
            "Verify invoice details, amounts and line items.",
            "high",
            len(
                invoice.get("items")
                or invoice.get("line_items")
                or []
            )
        )

        add_evidence(
            "Purchase order",
            "Purchase order records",
            bool(purchase_order) and bool(
                purchase_order.get("items")
                or purchase_order.get("line_items")
            ),
            "Compare ordered goods, quantities and prices with the invoice.",
            "high",
            len(
                purchase_order.get("items")
                or purchase_order.get("line_items")
                or []
            )
        )

        add_evidence(
            "Goods receipt",
            "Goods receipt records",
            bool(goods_receipt) and bool(
                goods_receipt.get("items")
                or goods_receipt.get("line_items")
            ),
            "Confirm that invoiced goods were received.",
            "high",
            len(
                goods_receipt.get("items")
                or goods_receipt.get("line_items")
                or []
            )
        )

        add_evidence(
            "Supplier records",
            "Supplier database",
            bool(supplier),
            "Verify supplier identity and registration details.",
            "high",
            1 if supplier else 0
        )

        add_evidence(
            "Previous supplier invoices",
            "Existing invoice records",
            bool(existing_invoices),
            (
                "Investigate previous invoices for possible duplicates."
                if existing_invoices
                else "No previous supplier invoices were found."
            ),
            "high",
            len(existing_invoices)
        )

        add_evidence(
            "Financial policies",
            "Active financial policy records",
            bool(policies),
            "Check invoice compliance with active financial policies.",
            "medium",
            len(policies)
        )

        tax_fields = (
            "tax_amount",
            "tax_rate",
            "tax",
            "vat_amount",
            "vat_rate",
            "tax_id"
        )

        tax_evidence_available = any(
            invoice.get(field) is not None
            for field in tax_fields
        )

        add_evidence(
            "Tax and VAT evidence",
            "Invoice tax information",
            tax_evidence_available,
            "Investigate tax calculations and available tax information.",
            "high",
            1 if tax_evidence_available else 0
        )

        missing_evidence = [
            item["evidence_type"]
            for item in evidence
            if item["availability"] == "missing"
        ]

        available_count = sum(
            1 for item in evidence
            if item["availability"] == "available"
        )

        return {
            "planning_status": "completed",
            "planning_method": "automatic_evidence_assessment",
            "total_evidence_categories": len(evidence),
            "available_evidence": available_count,
            "missing_evidence": len(missing_evidence),
            "evidence_requiring_investigation": evidence,
            "missing_evidence_items": missing_evidence,
            "investigation_required": bool(missing_evidence),
            "document_extraction": {
                "processing_status": extraction_result.get(
                    "processing_status", "not_provided"
                ),
                "extraction_status": extracted_data.get(
                    "extraction_status", "not_available"
                ),
                "invoice_fields_extracted": sorted(
                    extracted_invoice_fields
                ),
                "invoice_number_matches": invoice_number_matches,
                "document_amount_matches": document_amount_matches,
                "invoice_document_verified": invoice_document_available
            },
            "document_verification": {
                "identity_mismatch": document_identity_mismatch,
                "amount_mismatch": document_amount_mismatch,
                "database_invoice_number": database_invoice_number,
                "document_invoice_number": document_invoice_number,
                "database_invoice_total": database_invoice_amount,
                "document_extracted_total": extracted_document_amount
            },
            "recommendation": (
                "Investigate missing evidence before relying on the "
                "affected verification results."
                if missing_evidence
                else "All identified evidence categories are available "
                     "for investigation."
            )
        }

    @staticmethod
    def verify_resolution_evidence(
        resolution: dict,
        investigation_plan: dict,
        verification: dict,
        tax: dict,
        supplier_verification: dict,
        duplicate: dict,
        discrepancies: list
    ) -> dict:

        evidence_records = investigation_plan.get(
            "evidence_requiring_investigation", []
        )

        available_evidence = [
            item["evidence_type"]
            for item in evidence_records
            if item.get("availability") == "available"
        ]

        missing_evidence = [
            item["evidence_type"]
            for item in evidence_records
            if item.get("availability") == "missing"
        ]

        required_evidence = [
            "Invoice document",
            "Invoice record and line items",
            "Purchase order",
            "Goods receipt",
            "Supplier records"
        ]

        if duplicate.get("duplicate_detected", False):
            required_evidence.append("Previous supplier invoices")

        tax_discrepancy = any(
            str(item.get("type", "")).lower()
            in {"tax_mismatch", "tax_error"}
            for item in discrepancies
        )

        if tax_discrepancy:
            required_evidence.append("Tax and VAT evidence")

        unavailable_required = [
            item
            for item in required_evidence
            if item not in available_evidence
        ]

        verification_errors = []

        if not verification.get("is_valid", False):
            verification_errors.append(
                "Invoice verification has not passed."
            )

        if not tax.get("is_valid", False):
            verification_errors.append(
                "Tax verification has not passed."
            )

        if not supplier_verification.get("is_verified", False):
            verification_errors.append(
                "Supplier verification has not passed."
            )

        if duplicate.get("duplicate_detected", False):
            verification_errors.append(
                "A possible duplicate invoice requires investigation."
            )

        if unavailable_required:
            verification_errors.append(
                "Required supporting evidence is unavailable: "
                + ", ".join(unavailable_required)
            )

        if missing_evidence:
            verification_errors.append(
                "The investigation plan contains missing evidence: "
                + ", ".join(missing_evidence)
            )

        document_extraction = investigation_plan.get(
            "document_extraction", {}
        )

        document_verification = investigation_plan.get(
            "document_verification", {}
        )

        if not isinstance(document_extraction, dict):
            document_extraction = {}

        if not isinstance(document_verification, dict):
            document_verification = {}

        document_amount_mismatch = any(
            str(item.get("type", "")).lower() in {
                "document_database_amount_mismatch",
                "document_amount_validation_error"
            }
            for item in discrepancies
        )

        document_amount_mismatch = bool(
            document_amount_mismatch
            or document_verification.get("amount_mismatch", False)
            or (
                document_extraction.get("document_amount_matches") is False
                and document_extraction.get(
                    "extraction_status"
                ) == "completed"
            )
        )

        document_identity_mismatch = any(
            str(item.get("type", "")).lower()
            == "document_invoice_number_mismatch"
            for item in discrepancies
        )

        document_identity_mismatch = bool(
            document_identity_mismatch
            or document_verification.get("identity_mismatch", False)
            or (
                document_extraction.get("invoice_number_matches") is False
                and document_extraction.get(
                    "extraction_status"
                ) == "completed"
            )
        )

        if document_amount_mismatch:
            verification_errors.append(
                "The invoice document amount does not match the "
                "database invoice amount. Human verification is required."
            )

        if document_identity_mismatch:
            verification_errors.append(
                "The invoice number in the document does not match "
                "the database invoice number. Human verification is required."
            )

        proposal_exists = bool(resolution)

        if not proposal_exists:
            verification_errors.append(
                "No resolution proposal was generated."
            )

        blocked_statuses = {
            "blocked",
            "approval_required",
            "manual_review_required"
        }

        if resolution.get("resolution_status") in blocked_statuses:
            verification_errors.append(
                "The resolution proposal is not eligible for acceptance."
            )

        verified = (
            proposal_exists
            and not verification_errors
        )

        return {
            "verification_status": (
                "verified" if verified else "rejected"
            ),
            "evidence_verified": verified,
            "resolution_accepted": verified,
            "resolution_type": resolution.get("resolution_type"),
            "required_evidence": required_evidence,
            "available_evidence": available_evidence,
            "unavailable_required_evidence": unavailable_required,
            "missing_evidence": missing_evidence,
            "document_amount_mismatch": document_amount_mismatch,
            "document_identity_mismatch": document_identity_mismatch,
            "document_verification": {
                "identity_mismatch": document_identity_mismatch,
                "amount_mismatch": document_amount_mismatch,
                "database_invoice_number": document_verification.get(
                    "database_invoice_number"
                ),
                "document_invoice_number": document_verification.get(
                    "document_invoice_number"
                ),
                "database_invoice_total": document_verification.get(
                    "database_invoice_total"
                ),
                "document_extracted_total": document_verification.get(
                    "document_extracted_total"
                )
            },
            "verification_errors": verification_errors,
            "supporting_evidence_count": len(available_evidence),
            "verification_method": "evidence_based_resolution_verification",
            "explanation": (
                "The proposed resolution passed the supporting evidence "
                "and verification checks."
                if verified
                else "The proposed resolution cannot be accepted because "
                     "one or more supporting evidence checks failed."
            )
        }

    def process(
        self,
        invoice: dict,
        purchase_order: dict,
        goods_receipt: dict,
        policies: list,
        existing_invoices: list,
        supplier: dict,
        confidence_threshold: float = 0.85,
        document_extraction_result: dict | None = None
    ) -> dict:

        communication_log = []
        state = {}

        # TASK 1: INVESTIGATION PLANNING AGENT

        def run_investigation_planning(previous_results):
            plan = self.create_investigation_plan(
                invoice,
                purchase_order,
                goods_receipt,
                policies,
                existing_invoices,
                supplier,
                document_extraction_result
            )

            state["investigation_plan"] = plan

            self.send_agent_message(
                communication_log,
                "Investigation Planning Agent",
                "Validation Agent",
                "investigation_plan",
                plan
            )

            return plan

        # TASK 2: VALIDATION AGENT

        def run_validation(previous_results):
            verification = invoice_verification_service.verify_invoice(
                invoice
            )

            tax = tax_validation_service.validate_tax(invoice)

            supplier_verification = (
                supplier_verification_service.verify_supplier(supplier)
            )

            if not tax.get("is_valid", False):
                verification["is_valid"] = False
                verification.setdefault("errors", []).extend(
                    tax.get("errors", [])
                )

            if not supplier_verification.get("is_verified", False):
                verification["is_valid"] = False
                verification.setdefault("errors", []).extend(
                    supplier_verification.get("errors", [])
                )

            state["verification"] = verification
            state["tax"] = tax
            state["supplier_verification"] = supplier_verification

            findings = {
                "investigation_plan": state["investigation_plan"],
                "invoice_verification": verification,
                "tax_validation": tax,
                "supplier_verification": supplier_verification
            }

            self.send_agent_message(
                communication_log,
                "Validation Agent",
                "Fraud Detection Agent",
                "validation_findings",
                findings
            )

            return findings

        # TASK 3: FRAUD DETECTION AGENT

        def run_fraud_detection(previous_results):
            duplicate = duplicate_detection_service.detect_duplicate(
                invoice, existing_invoices
            )

            discrepancies = (
                discrepancy_detection_service.detect_discrepancies(
                    invoice, purchase_order, goods_receipt
                )
            )

            document_amount_discrepancy = (
                self.detect_document_amount_mismatch(invoice)
            )

            if document_amount_discrepancy:
                discrepancies.append(
                    document_amount_discrepancy
                )

                state["document_amount_mismatch"] = True
            else:
                state["document_amount_mismatch"] = bool(
                    invoice.get("document_amount_mismatch", False)
                    or state["investigation_plan"].get(
                        "document_verification", {}
                    ).get("amount_mismatch", False)
                )

            state["document_identity_mismatch"] = bool(
                invoice.get("document_identity_mismatch", False)
                or state["investigation_plan"].get(
                    "document_verification", {}
                ).get("identity_mismatch", False)
            )

            policy = policy_engine.evaluate_invoice(
                invoice, purchase_order, policies
            )

            state["duplicate"] = duplicate
            state["discrepancies"] = discrepancies
            state["policy"] = policy

            findings = {
                "duplicate_detection": duplicate,
                "discrepancies": discrepancies,
                "document_amount_discrepancy": (
                    document_amount_discrepancy
                ),
                "document_identity_mismatch": (
                    state["document_identity_mismatch"]
                ),
                "policy_evaluation": policy
            }

            self.send_agent_message(
                communication_log,
                "Fraud Detection Agent",
                "Reconciliation Agent",
                "fraud_and_compliance_findings",
                findings
            )

            return findings

        # TASK 4: RECONCILIATION AND AI ANOMALY DETECTION AGENTS

        def run_reconciliation(previous_results):
            matching = three_way_matching_service.match_invoice(
                invoice, purchase_order, goods_receipt
            )

            combined_discrepancies = self.remove_duplicate_discrepancies(
                matching.get("discrepancies", [])
                + state["discrepancies"]
            )

            matching["discrepancies"] = combined_discrepancies
            matching["discrepancy_count"] = len(combined_discrepancies)

            matching["matching_status"] = (
                "matched"
                if not combined_discrepancies
                else "discrepancies_found"
            )

            risk = risk_assessment_service.assess_risk(
                combined_discrepancies,
                state["duplicate"],
                state["policy"]
            )

            if state["duplicate"].get("duplicate_detected", False):
                risk["human_review_required"] = True
                risk["risk_level"] = "critical"

            if (
                state["document_amount_mismatch"]
                or state["document_identity_mismatch"]
            ):
                risk["human_review_required"] = True
                risk["risk_level"] = "high"
                risk["automatic_processing_allowed"] = False

            state["matching"] = matching
            state["combined_discrepancies"] = combined_discrepancies
            state["risk"] = risk

            # AI ANOMALY DETECTION
            # Advisory only. It cannot alter deterministic risk or decisions.

            try:
                anomaly_result = (
                    ai_anomaly_detection_service.analyze_anomalies({
                        "invoice": invoice,
                        "purchase_order": purchase_order,
                        "goods_receipt": goods_receipt,
                        "supplier": supplier,
                        "existing_invoices": existing_invoices,
                        "discrepancies": combined_discrepancies,
                        "duplicate_detection": state["duplicate"],
                        "matching_result": matching,
                        "policy_result": state["policy"],
                        "risk_assessment": risk,
                        "verification_result": state["verification"],
                        "tax_validation": state["tax"],
                        "supplier_verification": (
                            state["supplier_verification"]
                        ),
                        "investigation_plan": state["investigation_plan"]
                    })
                )

            except Exception as exc:
                anomaly_result = {
                    "ai_anomaly_status": "failed",
                    "error": str(exc),
                    "automated_action_taken": False
                }

            state["ai_anomaly"] = anomaly_result

            findings = {
                "matching_result": matching,
                "discrepancies": combined_discrepancies,
                "risk_assessment": risk,
                "ai_anomaly_detection": anomaly_result
            }

            self.send_agent_message(
                communication_log,
                "Reconciliation and AI Anomaly Detection Agents",
                "Resolution Agent",
                "reconciliation_and_anomaly_findings",
                findings
            )

            return findings

        # TASK 5: RESOLUTION AGENT

        def run_resolution(previous_results):
            decision = decision_engine.make_decision(
                state["matching"],
                state["combined_discrepancies"],
                state["policy"],
                invoice,
                confidence_threshold
            )

            missing_evidence = state[
                "investigation_plan"
            ].get("missing_evidence_items", [])

            if (
                state["document_amount_mismatch"]
                or state["document_identity_mismatch"]
            ):
                decision = {
                    "decision": "manual_review_required",
                    "risk_level": "high",
                    "automatic_resolution_allowed": False,
                    "reason": (
                        "The invoice document does not match the "
                        "database invoice record. Human verification "
                        "is required."
                    ),
                    "actions": [
                        "compare_document_and_database_invoice",
                        "verify_invoice_identity_and_amount",
                        "complete_manual_review"
                    ]
                }

            elif missing_evidence:
                decision = {
                    "decision": "manual_review_required",
                    "risk_level": "high",
                    "automatic_resolution_allowed": False,
                    "reason": (
                        "Required investigation evidence is missing: "
                        + ", ".join(missing_evidence)
                    ),
                    "actions": [
                        "obtain_missing_evidence",
                        "complete_manual_review"
                    ],
                    "supporting_evidence": missing_evidence
                }

            elif not state["verification"].get("is_valid", False):
                decision = {
                    "decision": "manual_review_required",
                    "risk_level": "high",
                    "automatic_resolution_allowed": False,
                    "reason": (
                        "Invoice, tax, or supplier verification failed."
                    ),
                    "actions": ["correct_verification_errors"]
                }

            elif state["duplicate"].get("duplicate_detected", False):
                decision = {
                    "decision": "human_approval_required",
                    "risk_level": "critical",
                    "automatic_resolution_allowed": False,
                    "reason": "A possible duplicate invoice was detected.",
                    "actions": ["investigate_possible_duplicate"],
                    "supporting_evidence": (
                        state["duplicate"].get("duplicates", [])
                    )
                }

            resolution = reconciliation_engine.propose_resolution(
                invoice,
                purchase_order,
                state["combined_discrepancies"],
                state["policy"],
                decision
            )

            if (
                state["document_amount_mismatch"]
                or state["document_identity_mismatch"]
            ):
                resolution["resolution_status"] = (
                    "manual_review_required"
                )
                resolution["resolution_type"] = None
                resolution["adjusted_amount"] = None
                resolution["recommendations"] = [
                    "Verify the invoice number printed on the document.",
                    "Verify the amount printed on the invoice document.",
                    "Compare the document with the database invoice record.",
                    "Obtain human approval before making any correction."
                ]
                resolution["explanation"] = (
                    "Automatic resolution is blocked because the "
                    "invoice document does not match the database record."
                )

            # AI RESOLUTION RECOMMENDATIONS
            # Advisory only. Cannot change the financial decision.

            try:
                ai_recommendations = (
                    ai_resolution_recommendations_service
                    .recommend_resolution({
                        "invoice": invoice,
                        "purchase_order": purchase_order,
                        "goods_receipt": goods_receipt,
                        "discrepancies": state["combined_discrepancies"],
                        "policy_result": state["policy"],
                        "decision_result": decision,
                        "risk_assessment": state["risk"],
                        "verification_result": state["verification"],
                        "tax_validation": state["tax"],
                        "supplier_verification": (
                            state["supplier_verification"]
                        ),
                        "duplicate_detection": state["duplicate"],
                        "investigation_plan": state["investigation_plan"],
                        "existing_resolution_proposal": resolution
                    })
                )

                resolution["ai_resolution_recommendations"] = (
                    ai_recommendations
                )

            except Exception as exc:
                resolution["ai_resolution_recommendations"] = {
                    "ai_resolution_status": "failed",
                    "error": str(exc),
                    "automated_action_taken": False
                }

            state["decision"] = decision
            state["resolution"] = resolution

            findings = {
                "decision": decision,
                "resolution_proposal": resolution,
                "ai_anomaly_detection": state["ai_anomaly"]
            }

            self.send_agent_message(
                communication_log,
                "Resolution Agent",
                "Evidence-Based Resolution Verification Agent",
                "resolution_proposal",
                findings
            )

            return findings

        # TASK 6: EVIDENCE-BASED RESOLUTION VERIFICATION AGENT

        def run_resolution_verification(previous_results):
            evidence_verification = self.verify_resolution_evidence(
                state["resolution"],
                state["investigation_plan"],
                state["verification"],
                state["tax"],
                state["supplier_verification"],
                state["duplicate"],
                state["combined_discrepancies"]
            )

            state["evidence_verification"] = evidence_verification

            if not evidence_verification["evidence_verified"]:
                state["decision"]["decision"] = "manual_review_required"
                state["decision"]["risk_level"] = "high"
                state["decision"]["automatic_resolution_allowed"] = False
                state["decision"]["reason"] = (
                    evidence_verification["explanation"]
                )
                state["decision"]["actions"] = [
                    "obtain_supporting_evidence",
                    "verify_resolution_again",
                    "complete_manual_review"
                ]

                state["resolution"]["resolution_status"] = (
                    "manual_review_required"
                )
                state["resolution"]["resolution_type"] = None
                state["resolution"]["adjusted_amount"] = None
                state["resolution"]["recommendations"] = [
                    "Obtain and verify the required supporting evidence.",
                    "Submit the proposed resolution for human review."
                ]
                state["resolution"]["explanation"] = (
                    evidence_verification["explanation"]
                )

            findings = {
                "evidence_verification": evidence_verification,
                "final_decision": state["decision"],
                "verified_resolution": state["resolution"]
            }

            self.send_agent_message(
                communication_log,
                "Evidence-Based Resolution Verification Agent",
                "Workflow and Reasoning Agent",
                "evidence_verification_result",
                findings
            )

            return findings

        # TASK 7: WORKFLOW AND REASONING AGENT

        def run_workflow(previous_results):
            workflow = workflow_engine.determine_next_action(
                state["verification"],
                state["matching"],
                state["policy"],
                state["decision"],
                state["risk"]
            )

            if (
                state["investigation_plan"].get("investigation_required")
                or not state["evidence_verification"].get(
                    "evidence_verified", False
                )
                or state["document_amount_mismatch"]
                or state["document_identity_mismatch"]
            ):
                workflow = {
                    "workflow_status": "under_review",
                    "next_action": "verify_invoice_amount_and_evidence",
                    "assigned_to": "human_reviewer",
                    "reason": state["decision"]["reason"]
                }

            reasoning = reasoning_engine.explain_decision(
                state["verification"],
                state["matching"],
                state["policy"],
                state["combined_discrepancies"],
                state["risk"],
                state["decision"],
                state["resolution"]
            )

            reasoning["decision"] = state["decision"]["decision"]
            reasoning["risk_level"] = state["decision"]["risk_level"]

            reasoning["evidence_verification"] = (
                state["evidence_verification"]
            )

            reasoning["document_amount_mismatch"] = (
                state["document_amount_mismatch"]
            )

            reasoning["document_identity_mismatch"] = (
                state["document_identity_mismatch"]
            )

            reasoning["ai_anomaly_detection"] = state["ai_anomaly"]

            reasoning["reasoning_summary"] = (
                "Evidence-based resolution verification was completed. "
                f"Verification status: "
                f"{state['evidence_verification']['verification_status']}. "
                f"Final decision: {state['decision']['decision']}. "
                f"Reason: {state['decision']['reason']}"
            )

            state["workflow"] = workflow
            state["reasoning"] = reasoning

            return {
                "workflow_result": workflow,
                "reasoning_result": reasoning
            }

        # CENTRAL ORCHESTRATION PLAN

        orchestration_result = agent_orchestrator.orchestrate([
            {
                "name": "Investigation Planning Agent",
                "depends_on": [],
                "execute": run_investigation_planning
            },
            {
                "name": "Validation Agent",
                "depends_on": ["Investigation Planning Agent"],
                "execute": run_validation
            },
            {
                "name": "Fraud Detection Agent",
                "depends_on": ["Validation Agent"],
                "execute": run_fraud_detection
            },
            {
                "name": "Reconciliation and AI Anomaly Detection Agents",
                "depends_on": ["Fraud Detection Agent"],
                "execute": run_reconciliation
            },
            {
                "name": "Resolution Agent",
                "depends_on": [
                    "Reconciliation and AI Anomaly Detection Agents"
                ],
                "execute": run_resolution
            },
            {
                "name": "Evidence-Based Resolution Verification Agent",
                "depends_on": ["Resolution Agent"],
                "execute": run_resolution_verification
            },
            {
                "name": "Workflow and Reasoning Agent",
                "depends_on": [
                    "Evidence-Based Resolution Verification Agent"
                ],
                "execute": run_workflow
            }
        ])

        if orchestration_result.get("orchestration_status") != "completed":
            raise RuntimeError(
                "Agent orchestration failed: "
                + str(orchestration_result.get("execution_history"))
            )

        return {
            "invoice_id": invoice.get("id"),
            "processing_status": "completed",
            "investigation_plan": state["investigation_plan"],
            "verification_result": state["verification"],
            "tax_validation_result": state["tax"],
            "supplier_verification_result": state["supplier_verification"],
            "duplicate_detection_result": state["duplicate"],
            "matching_result": state["matching"],
            "discrepancy_result": state["combined_discrepancies"],
            "policy_result": state["policy"],
            "risk_assessment": state["risk"],
            "ai_anomaly_detection": state["ai_anomaly"],
            "decision_result": state["decision"],
            "resolution_result": state["resolution"],
            "ai_resolution_recommendations": state["resolution"].get(
                "ai_resolution_recommendations", {}
            ),
            "evidence_verification_result": state[
                "evidence_verification"
            ],
            "document_amount_mismatch": state[
                "document_amount_mismatch"
            ],
            "document_identity_mismatch": state[
                "document_identity_mismatch"
            ],
            "workflow_result": state["workflow"],
            "reasoning_result": state["reasoning"],
            "agent_communication": {
                "enabled": True,
                "total_messages": len(communication_log),
                "communication_log": communication_log
            },
            "orchestration": {
                "enabled": True,
                "orchestration_id": orchestration_result[
                    "orchestration_id"
                ],
                "orchestration_status": orchestration_result[
                    "orchestration_status"
                ],
                "total_tasks": orchestration_result["total_tasks"],
                "completed_tasks": orchestration_result[
                    "completed_tasks"
                ],
                "execution_history": orchestration_result[
                    "execution_history"
                ]
            }
        }


agent_coordinator = AgentCoordinator()
