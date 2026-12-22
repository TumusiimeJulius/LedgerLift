
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db

from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.supplier import Supplier
from app.models.discrepancy import Discrepancy
from app.models.user import User

from app.services.ai_financial_assistant import (
    ai_financial_assistant_service,
)


router = APIRouter()


class FinancialAssistantRequest(BaseModel):
    question: str = Field(default="", max_length=2000)


@router.post("/ask")
def ask_financial_assistant(
    request: FinancialAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not current_user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Your account is inactive.",
        )

    try:
        invoices = db.query(Invoice).all()
        payments = db.query(Payment).all()
        suppliers = db.query(Supplier).all()
        discrepancies = db.query(Discrepancy).all()

        today = date.today()

        def get_currency(value):
            return (value or "UGX").upper()

        def get_amount(value):
            return Decimal(str(value or 0))

        completed_payments = [
            payment
            for payment in payments
            if (payment.payment_status or "").lower() == "completed"
        ]

        # Calculate completed payments allocated to each invoice.
        invoice_payment_totals = {}

        for payment in completed_payments:
            if payment.invoice_id is None:
                continue

            invoice_payment_totals.setdefault(
                payment.invoice_id,
                [],
            ).append(payment)

        financial_data = {
            "report_date": today.isoformat(),
            "currency_note": (
                "All financial calculations are grouped by currency. "
                "Payments are deducted from invoices only when their "
                "currencies match. Different currencies must never be combined."
            ),
            "invoice_summary": {},
            "payment_summary": {},
            "invoice_balance_details": [],
            "supplier_summary": {
                "total_suppliers": len(suppliers),
                "active_suppliers": sum(
                    1 for supplier in suppliers if supplier.is_active
                ),
                "inactive_suppliers": sum(
                    1 for supplier in suppliers if not supplier.is_active
                ),
            },
            "discrepancy_summary": {
                "total_discrepancies": len(discrepancies),
                "open_discrepancies": sum(
                    1
                    for item in discrepancies
                    if (item.status or "").lower() == "open"
                ),
                "critical_discrepancies": sum(
                    1
                    for item in discrepancies
                    if (item.severity or "").lower() == "critical"
                ),
            },
        }

        # Collect currencies represented in invoices and payments.
        currencies = sorted(
            {
                get_currency(invoice.currency)
                for invoice in invoices
            }
            |
            {
                get_currency(payment.currency)
                for payment in payments
            }
        )

        for currency in currencies:

            currency_invoices = [
                invoice
                for invoice in invoices
                if get_currency(invoice.currency) == currency
            ]

            currency_payments = [
                payment
                for payment in payments
                if get_currency(payment.currency) == currency
            ]

            total_invoiced = sum(
                (
                    get_amount(invoice.total_amount)
                    for invoice in currency_invoices
                ),
                Decimal("0"),
            )

            paid_amount = sum(
                (
                    get_amount(payment.amount)
                    for payment in currency_payments
                    if (payment.payment_status or "").lower() == "completed"
                ),
                Decimal("0"),
            )

            unpaid_invoices = [
                invoice
                for invoice in currency_invoices
                if (invoice.status or "").lower()
                not in {"paid", "completed", "cancelled", "rejected"}
            ]

            overdue_invoices = [
                invoice
                for invoice in unpaid_invoices
                if invoice.due_date and invoice.due_date < today
            ]

            outstanding_value = Decimal("0")
            total_overpaid = Decimal("0")
            invoice_balance_details = []

            for invoice in unpaid_invoices:

                invoice_currency = get_currency(invoice.currency)
                invoice_total = get_amount(invoice.total_amount)

                allocated_paid = Decimal("0")
                currency_mismatch_payments = []

                for payment in invoice_payment_totals.get(invoice.id, []):

                    payment_currency = get_currency(
                        payment.currency or invoice.currency
                    )

                    if payment_currency == invoice_currency:
                        allocated_paid += get_amount(payment.amount)
                    else:
                        currency_mismatch_payments.append({
                            "payment_id": payment.id,
                            "payment_currency": payment_currency,
                            "payment_amount": str(
                                get_amount(payment.amount)
                            ),
                        })

                remaining_balance = max(
                    invoice_total - allocated_paid,
                    Decimal("0"),
                )

                overpaid_amount = max(
                    allocated_paid - invoice_total,
                    Decimal("0"),
                )

                outstanding_value += remaining_balance
                total_overpaid += overpaid_amount

                if invoice.due_date:
                    invoice_is_overdue = invoice.due_date < today
                else:
                    invoice_is_overdue = False

                invoice_balance_details.append({
                    "invoice_id": invoice.id,
                    "invoice_number": invoice.invoice_number,
                    "currency": invoice_currency,
                    "invoice_total": str(invoice_total),
                    "completed_payments_allocated": str(allocated_paid),
                    "remaining_balance": str(remaining_balance),
                    "overpaid_amount": str(overpaid_amount),
                    "due_date": (
                        invoice.due_date.isoformat()
                        if invoice.due_date
                        else None
                    ),
                    "overdue": invoice_is_overdue,
                    "payment_currency_mismatches": currency_mismatch_payments,
                })

            financial_data["invoice_summary"][currency] = {
                "total_invoices": len(currency_invoices),
                "total_invoiced": str(total_invoiced),
                "unpaid_invoice_count": len(unpaid_invoices),
                "overdue_invoice_count": len(overdue_invoices),
                "unpaid_invoice_value": str(outstanding_value),
                "total_overpaid_amount": str(total_overpaid),
            }

            financial_data["payment_summary"][currency] = {
                "total_payment_records": len(currency_payments),
                "completed_payment_count": sum(
                    1
                    for payment in currency_payments
                    if (payment.payment_status or "").lower() == "completed"
                ),
                "completed_payment_amount": str(paid_amount),
                "pending_payment_count": sum(
                    1
                    for payment in currency_payments
                    if (payment.payment_status or "").lower() == "pending"
                ),
                "failed_payment_count": sum(
                    1
                    for payment in currency_payments
                    if (payment.payment_status or "").lower() == "failed"
                ),
            }

            financial_data["invoice_balance_details"].extend(
                invoice_balance_details
            )

        financial_data["discrepancy_details"] = [
            {
                "invoice_id": item.invoice_id,
                "type": item.discrepancy_type,
                "severity": item.severity,
                "description": item.description,
                "status": item.status,
                "difference_amount": (
                    str(item.difference_amount)
                    if item.difference_amount is not None
                    else None
                ),
            }
            for item in discrepancies
        ]

        financial_data["supplier_details"] = [
            {
                "supplier_id": supplier.id,
                "supplier_name": supplier.supplier_name,
                "active": supplier.is_active,
            }
            for supplier in suppliers
        ]

        result = ai_financial_assistant_service.generate_insights(
            financial_data=financial_data,
            question=request.question,
        )

        if result.get("ai_financial_status") == "failed":
            raise HTTPException(
                status_code=502,
                detail={
                    "message": "AI financial analysis failed.",
                    "error": result.get("error"),
                },
            )

        return {
            "message": "Financial analysis completed.",
            "assistant": "LedgerLift AI Financial Assistant",
            "requested_by": current_user.email,
            "financial_data": financial_data,
            "ai_result": result,
            "automated_action_taken": False,
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Financial assistant failed: {str(error)}",
        )
