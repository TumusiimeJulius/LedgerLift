from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.discrepancy import Discrepancy
from app.services.escalation_service import escalation_service


class TransactionMonitor:

    @staticmethod
    def monitor_transaction(
        db: Session,
        payment: Payment,
    ) -> list[Discrepancy]:

        discrepancies = []

        invoice = db.query(Invoice).filter(
            Invoice.id == payment.invoice_id
        ).first()

        if not invoice:
            raise ValueError("Associated invoice not found.")

        # 1. Detect duplicate transaction references.
        if payment.transaction_reference:
            duplicates = db.query(Payment).filter(
                Payment.id != payment.id,
                Payment.transaction_reference
                == payment.transaction_reference,
                Payment.payment_status == "Completed",
            ).all()

            if duplicates:
                discrepancies.append({
                    "discrepancy_type": "duplicate_transaction_reference",
                    "severity": "high",
                    "expected_value": None,
                    "actual_value": payment.transaction_reference,
                    "difference_amount": None,
                    "description": (
                        "Incoming payment uses a transaction reference "
                        "already recorded on another completed payment."
                    ),
                    "evidence": {
                        "transaction_reference": payment.transaction_reference,
                        "duplicate_payment_ids": [
                            item.id for item in duplicates
                        ],
                    },
                })

        # 2. Detect currency mismatches.
        if payment.currency.upper() != invoice.currency.upper():
            discrepancies.append({
                "discrepancy_type": "payment_currency_mismatch",
                "severity": "high",
                "expected_value": invoice.currency,
                "actual_value": payment.currency,
                "difference_amount": None,
                "description": (
                    "Payment currency does not match the invoice currency."
                ),
                "evidence": {
                    "invoice_id": invoice.id,
                    "payment_id": payment.id,
                },
            })

        # 3. Calculate total completed payments.
        completed_payments = db.query(Payment).filter(
            Payment.invoice_id == invoice.id,
            Payment.payment_status == "Completed",
        ).all()

        total_paid = sum(
            (
                Decimal(str(item.amount))
                for item in completed_payments
            ),
            Decimal("0.00"),
        )

        invoice_total = Decimal(str(invoice.total_amount))

        # 4. Detect overpayments.
        if total_paid > invoice_total:
            excess = total_paid - invoice_total

            discrepancies.append({
                "discrepancy_type": "payment_overpayment",
                "severity": "high",
                "expected_value": invoice_total,
                "actual_value": total_paid,
                "difference_amount": excess,
                "description": (
                    "Total completed payments exceed the invoice amount."
                ),
                "evidence": {
                    "invoice_id": invoice.id,
                    "payment_id": payment.id,
                    "total_paid": str(total_paid),
                },
            })

        # 5. Save detected discrepancies.
        saved_discrepancies = []

        for item in discrepancies:
            discrepancy = Discrepancy(
                invoice_id=invoice.id,
                discrepancy_type=item["discrepancy_type"],
                severity=item["severity"],
                expected_value=(
                    str(item["expected_value"])
                    if item["expected_value"] is not None
                    else None
                ),
                actual_value=(
                    str(item["actual_value"])
                    if item["actual_value"] is not None
                    else None
                ),
                difference_amount=item["difference_amount"],
                description=item["description"],
                evidence=item["evidence"],
                status="open",
            )

            db.add(discrepancy)
            db.flush()

            saved_discrepancies.append(discrepancy)

        # 6. Automatically escalate detected discrepancies.
        if saved_discrepancies:
            escalation_service.create_escalations(
                db=db,
                invoice_id=invoice.id,
                discrepancies=saved_discrepancies,
            )

        db.flush()

        return saved_discrepancies


transaction_monitor = TransactionMonitor()