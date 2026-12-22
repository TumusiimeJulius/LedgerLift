
from decimal import Decimal


class DuplicateDetectionService:

    @staticmethod
    def detect_duplicate(
        invoice: dict,
        existing_invoices: list
    ) -> dict:

        duplicates = []

        invoice_number = str(
            invoice.get("invoice_number", "")
        ).strip().lower()

        supplier_id = invoice.get("supplier_id")

        invoice_amount = Decimal(
            str(invoice.get("total_amount", 0))
        )

        for existing in existing_invoices:

            existing_number = str(
                existing.get("invoice_number", "")
            ).strip().lower()

            existing_supplier = existing.get("supplier_id")

            existing_amount = Decimal(
                str(existing.get("total_amount", 0))
            )

            same_invoice_number = (
                invoice_number
                and invoice_number == existing_number
            )

            same_supplier = supplier_id == existing_supplier

            same_amount = invoice_amount == existing_amount

            if same_invoice_number and same_supplier:
                duplicates.append({
                    "invoice_id": existing.get("id"),
                    "match_type": "exact_invoice_number",
                    "confidence": "high",
                    "description": (
                        "An invoice with the same invoice number "
                        "and supplier already exists."
                    )
                })

            elif same_supplier and same_amount and invoice_number:
                duplicates.append({
                    "invoice_id": existing.get("id"),
                    "match_type": "possible_duplicate",
                    "confidence": "medium",
                    "description": (
                        "An invoice from the same supplier with "
                        "the same amount already exists."
                    )
                })

        return {
            "duplicate_detected": bool(duplicates),
            "duplicate_count": len(duplicates),
            "duplicates": duplicates
        }


duplicate_detection_service = DuplicateDetectionService()
