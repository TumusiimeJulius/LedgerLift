
from decimal import Decimal
from pathlib import Path

from sqlalchemy.orm import Session

from app.models.invoice import Invoice
from app.models.invoice_item import InvoiceItem
from app.models.payment import Payment
from app.models.discrepancy import Discrepancy
from app.models.reconciliation import Reconciliation
from app.models.purchase_order import PurchaseOrder
from app.models.purchase_order_item import PurchaseOrderItem
from app.models.goods_receipt import GoodsReceipt
from app.models.goods_receipt_item import GoodsReceiptItem

from app.services.escalation_service import escalation_service
from app.services.invoice_extraction import invoice_extraction_service


class PostResolutionAuditor:

    @staticmethod
    def audit_completed_reconciliation(
        db: Session,
        reconciliation: Reconciliation,
    ) -> list[Discrepancy]:

        if reconciliation.resolution_status != "Completed":
            raise ValueError(
                "Only completed reconciliations can be audited."
            )

        invoice = db.query(Invoice).filter(
            Invoice.id == reconciliation.invoice_id
        ).first()

        if not invoice:
            raise ValueError("Associated invoice not found.")

        findings = []

        def add_finding(
            discrepancy_type,
            expected,
            actual,
            description,
            evidence=None,
            severity="high",
        ):
            findings.append({
                "type": discrepancy_type,
                "expected": expected,
                "actual": actual,
                "description": description,
                "evidence": evidence or {},
                "severity": severity,
            })

        invoice_total = Decimal(str(invoice.total_amount))

        # 1. Verify reconciliation adjustment.
        if reconciliation.adjusted_amount is not None:
            adjusted_amount = Decimal(
                str(reconciliation.adjusted_amount)
            )

            if adjusted_amount != invoice_total:
                add_finding(
                    "post_resolution_amount_mismatch",
                    adjusted_amount,
                    invoice_total,
                    "The invoice amount does not match the adjusted "
                    "amount recorded in the completed reconciliation.",
                    {
                        "reconciliation_id": reconciliation.id,
                    },
                )

        # 2. Recheck purchase order.
        purchase_order = None

        if invoice.purchase_order_id:
            purchase_order = db.query(PurchaseOrder).filter(
                PurchaseOrder.id == invoice.purchase_order_id
            ).first()

        if purchase_order:
            po_total = Decimal(str(purchase_order.total_amount))

            if invoice.currency.upper() != purchase_order.currency.upper():
                add_finding(
                    "post_resolution_currency_mismatch",
                    purchase_order.currency,
                    invoice.currency,
                    "Invoice currency still differs from purchase order currency.",
                    {
                        "purchase_order_id": purchase_order.id,
                    },
                )

            if invoice_total != po_total:
                add_finding(
                    "post_resolution_price_mismatch",
                    po_total,
                    invoice_total,
                    "Invoice total still differs from purchase order total.",
                    {
                        "purchase_order_id": purchase_order.id,
                    },
                )

            # 3. Recheck individual invoice items against PO items.
            invoice_items = db.query(InvoiceItem).filter(
                InvoiceItem.invoice_id == invoice.id
            ).all()

            po_items = db.query(PurchaseOrderItem).filter(
                PurchaseOrderItem.purchase_order_id == purchase_order.id
            ).all()

            for invoice_item in invoice_items:

                matching_item = None

                for po_item in po_items:
                    if (
                        invoice_item.product_code
                        and po_item.product_code
                        and invoice_item.product_code.strip().lower()
                        == po_item.product_code.strip().lower()
                    ):
                        matching_item = po_item
                        break

                    if (
                        not invoice_item.product_code
                        and invoice_item.item_description.strip().lower()
                        == po_item.item_description.strip().lower()
                    ):
                        matching_item = po_item
                        break

                if not matching_item:
                    add_finding(
                        "post_resolution_unmatched_invoice_item",
                        "Matching purchase order item",
                        invoice_item.product_code
                        or invoice_item.item_description,
                        "An invoice item still has no matching purchase order item.",
                        {
                            "invoice_item_id": invoice_item.id,
                            "product_code": invoice_item.product_code,
                        },
                    )
                    continue

                invoice_quantity = Decimal(
                    str(invoice_item.quantity)
                )

                po_quantity = Decimal(
                    str(matching_item.quantity)
                )

                if invoice_quantity != po_quantity:
                    add_finding(
                        "post_resolution_quantity_mismatch",
                        po_quantity,
                        invoice_quantity,
                        "Invoice item quantity still differs from "
                        "the purchase order quantity.",
                        {
                            "invoice_item_id": invoice_item.id,
                            "purchase_order_item_id": matching_item.id,
                            "product_code": invoice_item.product_code,
                        },
                    )

                invoice_price = Decimal(
                    str(invoice_item.unit_price)
                )

                po_price = Decimal(
                    str(matching_item.unit_price)
                )

                if invoice_price != po_price:
                    add_finding(
                        "post_resolution_unit_price_mismatch",
                        po_price,
                        invoice_price,
                        "Invoice item unit price still differs from "
                        "the purchase order unit price.",
                        {
                            "invoice_item_id": invoice_item.id,
                            "purchase_order_item_id": matching_item.id,
                            "product_code": invoice_item.product_code,
                        },
                    )

            # 4. Check for purchase order items missing from invoice.
            for po_item in po_items:

                matched = any(
                    (
                        invoice_item.product_code
                        and po_item.product_code
                        and invoice_item.product_code.strip().lower()
                        == po_item.product_code.strip().lower()
                    )
                    or (
                        not invoice_item.product_code
                        and invoice_item.item_description.strip().lower()
                        == po_item.item_description.strip().lower()
                    )
                    for invoice_item in invoice_items
                )

                if not matched:
                    add_finding(
                        "post_resolution_missing_invoice_item",
                        po_item.product_code or po_item.item_description,
                        "Missing from invoice",
                        "A purchase order item is still missing from the invoice.",
                        {
                            "purchase_order_item_id": po_item.id,
                        },
                    )

            # 5. Recheck goods receipt quantities.
            receipts = db.query(GoodsReceipt).filter(
                GoodsReceipt.purchase_order_id == purchase_order.id
            ).all()

            for po_item in po_items:

                receipt_items = []

                for receipt in receipts:
                    receipt_items.extend(
                        db.query(GoodsReceiptItem).filter(
                            GoodsReceiptItem.goods_receipt_id == receipt.id,
                            GoodsReceiptItem.purchase_order_item_id == po_item.id,
                        ).all()
                    )

                if not receipt_items:
                    continue

                accepted_quantity = Decimal("0.00")

                for receipt_item in receipt_items:
                    if receipt_item.accepted_quantity is not None:
                        accepted = Decimal(
                            str(receipt_item.accepted_quantity)
                        )
                    else:
                        accepted = (
                            Decimal(str(receipt_item.received_quantity))
                            - Decimal(str(receipt_item.rejected_quantity))
                        )

                    accepted_quantity += max(
                        accepted,
                        Decimal("0.00"),
                    )

                invoiced_item = next(
                    (
                        item for item in invoice_items
                        if (
                            item.product_code
                            and po_item.product_code
                            and item.product_code.strip().lower()
                            == po_item.product_code.strip().lower()
                        )
                    ),
                    None,
                )

                if invoiced_item:
                    invoiced_quantity = Decimal(
                        str(invoiced_item.quantity)
                    )

                    if invoiced_quantity > accepted_quantity:
                        add_finding(
                            "post_resolution_goods_receipt_mismatch",
                            accepted_quantity,
                            invoiced_quantity,
                            "Invoiced quantity still exceeds the accepted "
                            "goods receipt quantity.",
                            {
                                "purchase_order_item_id": po_item.id,
                                "invoice_item_id": invoiced_item.id,
                            },
                        )

        # 6. Recheck attached invoice document.
        if invoice.document_path:
            document_path = Path(invoice.document_path)

            if not document_path.is_absolute():
                document_path = Path.cwd() / document_path

            if document_path.exists():
                try:
                    document_text = (
                        invoice_extraction_service.extract_text(
                            str(document_path)
                        )
                    )

                    extracted = (
                        invoice_extraction_service.extract_invoice_data(
                            document_text
                        )
                    )

                    extracted_number = extracted.get("invoice_number")

                    if (
                        extracted_number
                        and extracted_number.strip().upper()
                        != invoice.invoice_number.strip().upper()
                    ):
                        add_finding(
                            "post_resolution_document_number_mismatch",
                            invoice.invoice_number,
                            extracted_number,
                            "Attached invoice document number still differs "
                            "from the database invoice number.",
                        )

                    extracted_amount = extracted.get("total_amount")

                    if extracted_amount is not None:
                        document_amount = Decimal(
                            str(extracted_amount)
                        )

                        if document_amount != invoice_total:
                            add_finding(
                                "post_resolution_document_amount_mismatch",
                                invoice_total,
                                document_amount,
                                "Attached invoice document total still "
                                "differs from the database invoice total.",
                                {
                                    "document_path": str(document_path),
                                },
                            )

                    extracted_currency = extracted.get("currency")

                    if (
                        extracted_currency
                        and extracted_currency.upper()
                        != invoice.currency.upper()
                    ):
                        add_finding(
                            "post_resolution_document_currency_mismatch",
                            invoice.currency,
                            extracted_currency,
                            "Attached invoice document currency still "
                            "differs from the database invoice currency.",
                        )

                except (ValueError, OSError, Exception) as exc:
                    add_finding(
                        "post_resolution_document_audit_failure",
                        "Successfully readable invoice document",
                        str(exc),
                        "The attached invoice document could not be "
                        "independently rechecked.",
                    )

        # 7. Recheck completed payments.
        payments = db.query(Payment).filter(
            Payment.invoice_id == invoice.id,
            Payment.payment_status == "Completed",
        ).all()

        total_paid = sum(
            (
                Decimal(str(payment.amount))
                for payment in payments
            ),
            Decimal("0.00"),
        )

        if total_paid > invoice_total:
            add_finding(
                "post_resolution_overpayment",
                invoice_total,
                total_paid,
                "An overpayment remains after reconciliation.",
            )

        # 8. Check payment currency consistency.
        for payment in payments:
            if payment.currency.upper() != invoice.currency.upper():
                add_finding(
                    "post_resolution_payment_currency_mismatch",
                    invoice.currency,
                    payment.currency,
                    "A completed payment still has a currency "
                    "that differs from the invoice currency.",
                    {
                        "payment_id": payment.id,
                    },
                )

        # 9. Check duplicate completed transaction references.
        references = {}

        for payment in payments:
            reference = payment.transaction_reference

            if reference:
                references.setdefault(reference, []).append(payment.id)

        for reference, payment_ids in references.items():
            if len(payment_ids) > 1:
                add_finding(
                    "post_resolution_duplicate_transaction",
                    "Unique transaction reference",
                    reference,
                    "Duplicate completed transaction references "
                    "remain after reconciliation.",
                    {
                        "payment_ids": payment_ids,
                    },
                )

        # 10. Save findings without duplicating existing open audit records.
        saved_discrepancies = []

        for finding in findings:
            existing = db.query(Discrepancy).filter(
                Discrepancy.invoice_id == invoice.id,
                Discrepancy.discrepancy_type == finding["type"],
                Discrepancy.status == "open",
            ).first()

            if existing:
                continue

            discrepancy = Discrepancy(
                invoice_id=invoice.id,
                discrepancy_type=finding["type"],
                severity=finding["severity"],
                expected_value=str(finding["expected"]),
                actual_value=str(finding["actual"]),
                description=finding["description"],
                evidence={
                    "reconciliation_id": reconciliation.id,
                    "audit_type": "post_resolution",
                    **finding["evidence"],
                },
                status="open",
            )

            db.add(discrepancy)
            db.flush()

            saved_discrepancies.append(discrepancy)

        # 11. Automatically escalate remaining inconsistencies.
        if saved_discrepancies:
            escalation_service.create_escalations(
                db=db,
                invoice_id=invoice.id,
                discrepancies=saved_discrepancies,
            )

        db.flush()

        return saved_discrepancies


post_resolution_auditor = PostResolutionAuditor()
