
from decimal import Decimal, InvalidOperation


class InvoiceVerificationService:

    @staticmethod
    def verify_invoice(invoice: dict) -> dict:

        errors = []
        warnings = []

        required_fields = [
            "invoice_number",
            "supplier_id",
            "invoice_date",
            "currency",
            "total_amount"
        ]

        for field in required_fields:
            if invoice.get(field) in (None, ""):
                errors.append({
                    "field": field,
                    "message": f"Required field '{field}' is missing."
                })

        amount = invoice.get("total_amount")

        if amount is not None:
            try:
                if Decimal(str(amount)) <= 0:
                    errors.append({
                        "field": "total_amount",
                        "message": "Invoice total must be greater than zero."
                    })
            except (InvalidOperation, ValueError):
                errors.append({
                    "field": "total_amount",
                    "message": "Invoice total must be a valid number."
                })

        invoice_number = invoice.get("invoice_number")

        if invoice_number and len(str(invoice_number).strip()) < 3:
            warnings.append({
                "field": "invoice_number",
                "message": "Invoice number appears unusually short."
            })

        if invoice.get("currency") and len(str(invoice["currency"])) != 3:
            errors.append({
                "field": "currency",
                "message": "Currency must be a three-letter currency code."
            })

        return {
            "verification_status": "valid" if not errors else "invalid",
            "is_valid": not errors,
            "error_count": len(errors),
            "warning_count": len(warnings),
            "errors": errors,
            "warnings": warnings
        }


invoice_verification_service = InvoiceVerificationService()
