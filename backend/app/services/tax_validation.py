
from decimal import Decimal, InvalidOperation


class TaxValidationService:

    @staticmethod
    def validate_tax(invoice: dict) -> dict:

        errors = []
        warnings = []

        subtotal = invoice.get("subtotal", 0)
        tax_amount = invoice.get("tax_amount", 0)
        total_amount = invoice.get("total_amount", 0)

        try:
            subtotal = Decimal(str(subtotal))
            tax_amount = Decimal(str(tax_amount))
            total_amount = Decimal(str(total_amount))

            if subtotal < 0:
                errors.append("Invoice subtotal cannot be negative.")

            if tax_amount < 0:
                errors.append("Tax amount cannot be negative.")

            if total_amount < 0:
                errors.append("Invoice total cannot be negative.")

            expected_total = subtotal + tax_amount

            if expected_total != total_amount:
                errors.append(
                    "Invoice total does not equal subtotal plus tax."
                )

            if subtotal == 0 and tax_amount > 0:
                warnings.append(
                    "Tax is charged on an invoice with zero subtotal."
                )

        except (InvalidOperation, ValueError, TypeError):
            errors.append("Invoice contains invalid financial amounts.")

        return {
            "tax_validation_status": (
                "valid" if not errors else "invalid"
            ),
            "is_valid": not errors,
            "error_count": len(errors),
            "warning_count": len(warnings),
            "errors": errors,
            "warnings": warnings
        }


tax_validation_service = TaxValidationService()
