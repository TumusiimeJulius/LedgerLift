import json
import re

from app.services.openai_service import cohere_service


class AIInvoiceUnderstandingService:

    SYSTEM_PROMPT = """
    You are LedgerLift's AI invoice understanding assistant.

    Extract invoice information accurately from the supplied text.

    Return ONLY valid JSON with these fields:
    invoice_number, invoice_date, due_date, supplier_name,
    currency, subtotal, tax_amount, total_amount,
    purchase_order_number, payment_terms.

    Use null when information is missing.
    Do not invent information.
    Return monetary amounts as numbers.
    """

    def understand_invoice(self, invoice_text: str) -> dict:

        if not invoice_text or not invoice_text.strip():
            raise ValueError("Invoice text cannot be empty.")

        response = cohere_service.generate_response(
            system_prompt=self.SYSTEM_PROMPT,
            user_prompt=invoice_text
        )

        cleaned_response = response.strip()

        cleaned_response = re.sub(
            r"^```(?:json)?\s*",
            "",
            cleaned_response,
            flags=re.IGNORECASE
        )

        cleaned_response = re.sub(
            r"\s*```$",
            "",
            cleaned_response
        )

        try:
            data = json.loads(cleaned_response)

        except json.JSONDecodeError as exc:
            raise ValueError(
                "AI returned invalid JSON invoice data."
            ) from exc

        if not isinstance(data, dict):
            raise ValueError(
                "AI response must be a JSON object."
            )

        return {
            "ai_extraction_status": "completed",
            "extracted_data": data
        }


ai_invoice_understanding_service = (
    AIInvoiceUnderstandingService()
)