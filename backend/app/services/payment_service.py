
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from uuid import uuid4

from sqlalchemy.orm import Session

from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.reconciliation import Reconciliation
from app.models.approval import Approval
from app.services.transaction_monitor import transaction_monitor


class PaymentService:

    @staticmethod
    def calculate_payment_summary(db: Session, invoice: Invoice) -> dict:
        completed_payments = (
            db.query(Payment)
            .filter(
                Payment.invoice_id == invoice.id,
                Payment.payment_status == "Completed",
            )
            .all()
        )

        invoice_total = Decimal(str(invoice.total_amount))
        total_paid = sum(
            (Decimal(str(item.amount)) for item in completed_payments),
            Decimal("0.00"),
        )

        outstanding = max(invoice_total - total_paid, Decimal("0.00"))

        percentage = (
            (total_paid / invoice_total) * Decimal("100")
            if invoice_total > 0 else Decimal("0.00")
        )

        percentage = percentage.quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

        if total_paid >= invoice_total:
            status = "Paid"
        elif total_paid > 0:
            status = "Partially Paid"
        else:
            status = "Unpaid"

        return {
            "invoice_total": invoice_total,
            "total_paid": total_paid,
            "outstanding_amount": outstanding,
            "percentage_paid": percentage,
            "payment_status": status,
        }

    @staticmethod
    def update_invoice_payment_status(db: Session, invoice: Invoice) -> dict:
        summary = PaymentService.calculate_payment_summary(db, invoice)
        invoice.status = summary["payment_status"]
        return summary

    @staticmethod
    def initiate_payment(
        db: Session,
        invoice_id: int,
        amount: Decimal,
        currency: str,
        payment_method: str,
        user_id: int,
    ) -> Payment:

        try:
            invoice = (
                db.query(Invoice)
                .filter(Invoice.id == invoice_id)
                .with_for_update()
                .first()
            )

            if not invoice:
                raise ValueError("Invoice not found.")

            if invoice.status not in [
                "Ready for Processing",
                "Partially Paid",
            ]:
                raise ValueError(
                    "Invoice is not ready for payment processing."
                )

            reconciliation = (
                db.query(Reconciliation)
                .filter(Reconciliation.invoice_id == invoice_id)
                .order_by(Reconciliation.id.desc())
                .first()
            )

            if (
                not reconciliation
                or reconciliation.resolution_status != "Completed"
            ):
                raise ValueError(
                    "Invoice reconciliation must be completed before payment."
                )

            pending_approval = (
                db.query(Approval)
                .filter(
                    Approval.invoice_id == invoice_id,
                    Approval.approval_status == "Pending",
                )
                .first()
            )

            if pending_approval:
                raise ValueError(
                    "Invoice has a pending approval and cannot be paid."
                )

            if currency.upper() != invoice.currency.upper():
                raise ValueError(
                    "Payment currency does not match invoice currency."
                )

            amount = Decimal(str(amount)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

            if amount <= 0:
                raise ValueError(
                    "Payment amount must be greater than zero."
                )

            summary = PaymentService.calculate_payment_summary(db, invoice)

            if summary["outstanding_amount"] <= 0:
                raise ValueError(
                    "Invoice has already been fully paid."
                )

            if amount > summary["outstanding_amount"]:
                raise ValueError(
                    f"Payment exceeds outstanding balance of "
                    f"{summary['outstanding_amount']}."
                )

            payment = Payment(
                invoice_id=invoice_id,
                payment_reference=f"PAY-{uuid4().hex[:12].upper()}",
                amount=amount,
                currency=currency.upper(),
                payment_method=payment_method,
                payment_status="Pending",
                initiated_by=user_id,
            )

            db.add(payment)
            db.commit()
            db.refresh(payment)

            return payment

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def simulate_sandbox_payment(
        db: Session,
        payment_id: int,
        outcome: str,
    ) -> Payment:
        """
        Simulates a payment for testing only.
        This does not connect to a bank or mobile-money provider.
        """

        try:
            if outcome not in ["success", "failure"]:
                raise ValueError(
                    "Sandbox outcome must be success or failure."
                )

            payment = (
                db.query(Payment)
                .filter(Payment.id == payment_id)
                .with_for_update()
                .first()
            )

            if not payment:
                raise ValueError("Payment not found.")

            if payment.payment_status != "Pending":
                raise ValueError(
                    "Only pending payments can be simulated."
                )

            invoice = (
                db.query(Invoice)
                .filter(Invoice.id == payment.invoice_id)
                .with_for_update()
                .first()
            )

            if not invoice:
                raise ValueError("Associated invoice not found.")

            payment.payment_method = (
                f"SANDBOX - {payment.payment_method}"
                if not payment.payment_method.startswith("SANDBOX - ")
                else payment.payment_method
            )

            payment.processed_at = datetime.now(timezone.utc)

            if outcome == "failure":
                payment.payment_status = "Failed"
                payment.transaction_reference = (
                    f"SBX-FAIL-{uuid4().hex[:12].upper()}"
                )
                payment.failure_reason = (
                    "SANDBOX SIMULATION: Simulated payment failure. "
                    "No real money was transferred."
                )

            else:
                summary = PaymentService.calculate_payment_summary(
                    db, invoice
                )

                if payment.amount > summary["outstanding_amount"]:
                    raise ValueError(
                        "This payment would exceed the outstanding "
                        "invoice balance."
                    )

                payment.payment_status = "Completed"
                payment.transaction_reference = (
                    f"SBX-SUCCESS-{uuid4().hex[:12].upper()}"
                )
                payment.failure_reason = None

                db.flush()

                transaction_monitor.monitor_transaction(
                    db=db,
                    payment=payment,
                )

                PaymentService.update_invoice_payment_status(
                    db, invoice
                )

            db.commit()
            db.refresh(payment)

            return payment

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def update_payment_status(
        db: Session,
        payment_id: int,
        payment_status: str,
        transaction_reference: str | None = None,
        failure_reason: str | None = None,
    ) -> Payment:

        try:
            payment = (
                db.query(Payment)
                .filter(Payment.id == payment_id)
                .with_for_update()
                .first()
            )

            if not payment:
                raise ValueError("Payment not found.")

            if payment.payment_status != "Pending":
                raise ValueError(
                    "Only pending payments can be updated."
                )

            if payment_status not in ["Completed", "Failed"]:
                raise ValueError(
                    "Payment status must be Completed or Failed."
                )

            invoice = (
                db.query(Invoice)
                .filter(Invoice.id == payment.invoice_id)
                .with_for_update()
                .first()
            )

            if not invoice:
                raise ValueError("Associated invoice not found.")

            if payment_status == "Completed":

                if (
                    not transaction_reference
                    or not transaction_reference.strip()
                ):
                    raise ValueError(
                        "Transaction reference is required "
                        "for completed payments."
                    )

                summary = PaymentService.calculate_payment_summary(
                    db, invoice
                )

                if payment.amount > summary["outstanding_amount"]:
                    raise ValueError(
                        "This payment would exceed the invoice "
                        "outstanding balance."
                    )

                payment.transaction_reference = (
                    transaction_reference.strip()
                )
                payment.failure_reason = None

            else:
                if not failure_reason or not failure_reason.strip():
                    raise ValueError(
                        "Failure reason is required for failed payments."
                    )

                payment.failure_reason = failure_reason.strip()
                payment.transaction_reference = None

            payment.payment_status = payment_status
            payment.processed_at = datetime.now(timezone.utc)

            if payment_status == "Completed":

                db.flush()

                transaction_monitor.monitor_transaction(
                    db=db,
                    payment=payment,
                )

                PaymentService.update_invoice_payment_status(
                    db, invoice
                )

            db.commit()
            db.refresh(payment)

            return payment

        except Exception:
            db.rollback()
            raise
