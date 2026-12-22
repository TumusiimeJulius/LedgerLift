
import re


class SupplierVerificationService:

    @staticmethod
    def verify_supplier(supplier: dict) -> dict:

        errors = []
        warnings = []

        required_fields = [
            "supplier_name",
            "supplier_code",
            "email"
        ]

        for field in required_fields:
            if not supplier.get(field):
                errors.append({
                    "field": field,
                    "message": f"Supplier {field} is required."
                })

        email = supplier.get("email")

        if email:
            email_pattern = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"

            if not re.match(email_pattern, email):
                errors.append({
                    "field": "email",
                    "message": "Supplier email address is invalid."
                })

        tax_number = supplier.get("tax_identification_number")

        if not tax_number:
            warnings.append({
                "field": "tax_identification_number",
                "message": "Supplier tax identification number is missing."
            })

        if supplier.get("is_active") is False:
            errors.append({
                "field": "is_active",
                "message": "Supplier is currently inactive."
            })

        return {
            "verification_status": "verified" if not errors else "failed",
            "is_verified": not errors,
            "error_count": len(errors),
            "warning_count": len(warnings),
            "errors": errors,
            "warnings": warnings
        }


supplier_verification_service = SupplierVerificationService()
