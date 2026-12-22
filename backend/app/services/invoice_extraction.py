
import re
from decimal import Decimal, InvalidOperation
from pathlib import Path

from pypdf import PdfReader


class InvoiceExtractionService:

    @staticmethod
    def extract_text(file_path: str) -> str:
        path = Path(file_path)

        if not path.exists():
            raise FileNotFoundError(
                f"Invoice file not found: {file_path}"
            )

        extension = path.suffix.lower()

        if extension == ".txt":
            return path.read_text(
                encoding="utf-8",
                errors="ignore"
            )

        if extension == ".pdf":
            reader = PdfReader(str(path))
            return "\n".join(
                page.extract_text() or ""
                for page in reader.pages
            )

        raise ValueError(
            f"Unsupported extraction format: {extension}"
        )

    @staticmethod
    def extract_invoice_data(text: str) -> dict:
        patterns = {
            "invoice_number": (
                r"Invoice\s*(?:Number|No\.?|#)\s*"
                r"[:\-]?\s*([A-Z0-9\-/]+)"
            ),
            "invoice_date": (
                r"Invoice\s*Date\s*[:\-]?\s*"
                r"(\d{4}-\d{2}-\d{2})"
            ),
            "due_date": (
                r"Due\s*Date\s*[:\-]?\s*"
                r"(\d{4}-\d{2}-\d{2})"
            ),
            "currency": r"\b(UGX|USD|EUR|GBP)\b",
        }

        extracted_data = {}

        for field, pattern in patterns.items():
            match = re.search(
                pattern,
                text,
                re.IGNORECASE
            )

            if match:
                extracted_data[field] = match.group(1).strip()

        # Prefer an explicitly labelled final amount.
        total_patterns = [
            r"(?:Total\s+Due|Amount\s+Due|Balance\s+Due|"
            r"Total\s+Payable|Grand\s+Total|Invoice\s+Total)"
            r"\s*[:\-]?\s*(?:UGX|USD|EUR|GBP)?\s*"
            r"([0-9,]+(?:\.\d{1,2})?)",

            r"Total\s*Amount\s*[:\-]?\s*"
            r"(?:UGX|USD|EUR|GBP)?\s*"
            r"([0-9,]+(?:\.\d{1,2})?)",
        ]

        total_amount = None

        for pattern in total_patterns:
            matches = re.findall(
                pattern,
                text,
                re.IGNORECASE
            )

            if matches:
                total_amount = matches[-1]
                break

        if total_amount is not None:
            try:
                amount = Decimal(
                    total_amount.replace(",", "")
                )

                extracted_data["total_amount"] = float(amount)

            except InvalidOperation:
                pass

        extracted_data["extraction_status"] = (
            "completed"
            if extracted_data
            else "no_data_found"
        )

        return extracted_data


invoice_extraction_service = InvoiceExtractionService()
