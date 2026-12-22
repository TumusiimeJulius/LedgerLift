import json
import re

from app.services.openai_service import cohere_service


class AIFraudDetectionService:

    SYSTEM_PROMPT = """
    You are LedgerLift's AI fraud detection assistant.

    Analyse only the information supplied.

    IMPORTANT RULES:
    - Never invent invoice history or previous invoices.
    - Never claim an invoice is a duplicate without comparison records.
    - Never classify an invoice number as suspicious merely because
      its format is unfamiliar.
    - Missing information is not proof of fraud.
    - Do not assume an amount is unusual without a supplied benchmark.
    - Distinguish observed facts from possible concerns.
    - Do not claim fraud is proven.
    - Recommend human review when there is a genuine concern.

    Return ONLY valid JSON with:
    fraud_suspected (boolean),
    risk_level (low, medium, high, critical),
    risk_score (integer from 0 to 100),
    suspicious_indicators (array of strings),
    explanation (string),
    human_review_required (boolean).

    Use a low risk score when there is insufficient evidence.
    """

    def analyse_invoice(self, invoice: dict) -> dict:

        if not isinstance(invoice, dict) or not invoice:
            raise ValueError(
                "Invoice data must be a non-empty dictionary."
            )

        response = cohere_service.generate_response(
            system_prompt=self.SYSTEM_PROMPT,
            user_prompt=json.dumps(invoice, default=str)
        )

        cleaned_response = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            response.strip(),
            flags=re.IGNORECASE
        )

        try:
            result = json.loads(cleaned_response)

        except json.JSONDecodeError as exc:
            raise ValueError(
                "AI returned invalid fraud analysis JSON."
            ) from exc

        if not isinstance(result, dict):
            raise ValueError(
                "AI fraud analysis must be a JSON object."
            )

        required_fields = {
            "fraud_suspected",
            "risk_level",
            "risk_score",
            "suspicious_indicators",
            "explanation",
            "human_review_required"
        }

        if not required_fields.issubset(result):
            raise ValueError(
                "AI fraud analysis is missing required fields."
            )

        if not isinstance(result["fraud_suspected"], bool):
            raise ValueError("Invalid fraud_suspected value.")

        if result["risk_level"] not in (
            "low", "medium", "high", "critical"
        ):
            raise ValueError("Invalid AI risk level.")

        if (
            isinstance(result["risk_score"], bool)
            or not isinstance(result["risk_score"], int)
            or not 0 <= result["risk_score"] <= 100
        ):
            raise ValueError("Invalid AI risk score.")

        if not isinstance(result["suspicious_indicators"], list):
            raise ValueError("Invalid suspicious indicators.")

        if not all(
            isinstance(item, str)
            for item in result["suspicious_indicators"]
        ):
            raise ValueError("Invalid suspicious indicator entries.")

        if not isinstance(result["explanation"], str):
            raise ValueError("Invalid AI explanation.")

        if not isinstance(result["human_review_required"], bool):
            raise ValueError("Invalid human review flag.")

        return {
            "ai_fraud_analysis_status": "completed",
            "ai_fraud_analysis": result,
            "automated_action_taken": False
        }


ai_fraud_detection_service = AIFraudDetectionService()