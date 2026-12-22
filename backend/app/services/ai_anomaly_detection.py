import json
import re

from app.services.openai_service import cohere_service


class AIAnomalyDetectionService:

    SYSTEM_PROMPT = """
    You are LedgerLift's AI anomaly detection assistant.

    Analyse invoice, purchase order, goods receipt, payment,
    supplier and reconciliation evidence to identify unusual
    patterns or inconsistencies.

    Examine:
    - Unusual invoice amounts based on supplied comparison data.
    - Inconsistent invoice and purchase order information.
    - Unusual quantities or unit prices.
    - Currency inconsistencies.
    - Duplicate indicators.
    - Unusual payment patterns.
    - Missing or inconsistent supporting evidence.

    IMPORTANT RULES:
    - Use only the supplied evidence.
    - Never invent historical transactions or benchmarks.
    - Do not call an unusual transaction fraudulent.
    - Do not treat missing information as proof of wrongdoing.
    - Clearly distinguish confirmed inconsistencies from possible
      anomalies.
    - If comparison data is unavailable, state that limitation.
    - Never modify financial records.
    - Never approve invoices or authorize payments.
    - Never initiate financial transactions.
    - Require human review where appropriate.

    Return ONLY valid JSON with:
    anomaly_detected (boolean),
    anomaly_score (integer from 0 to 100),
    anomaly_level (low, medium, high, critical),
    detected_anomalies (array of strings),
    explanation (string),
    human_review_required (boolean).
    """

    def analyze_anomalies(self, evidence: dict) -> dict:

        if not isinstance(evidence, dict) or not evidence:
            raise ValueError(
                "Anomaly detection evidence must be a non-empty dictionary."
            )

        response = cohere_service.generate_response(
            system_prompt=self.SYSTEM_PROMPT,
            user_prompt=json.dumps(evidence, default=str)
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
                "AI returned invalid anomaly detection JSON."
            ) from exc

        if not isinstance(result, dict):
            raise ValueError(
                "AI anomaly detection response must be a JSON object."
            )

        required_fields = {
            "anomaly_detected",
            "anomaly_score",
            "anomaly_level",
            "detected_anomalies",
            "explanation",
            "human_review_required"
        }

        if not required_fields.issubset(result):
            raise ValueError(
                "AI anomaly detection response is missing required fields."
            )

        if not isinstance(result["anomaly_detected"], bool):
            raise ValueError("Invalid anomaly detection flag.")

        score = result["anomaly_score"]

        if (
            not isinstance(score, int)
            or isinstance(score, bool)
            or not 0 <= score <= 100
        ):
            raise ValueError("Anomaly score must be an integer from 0 to 100.")

        valid_levels = {
            "low",
            "medium",
            "high",
            "critical"
        }

        if result["anomaly_level"] not in valid_levels:
            raise ValueError("Invalid anomaly level.")

        if not isinstance(result["detected_anomalies"], list):
            raise ValueError("Invalid detected anomalies.")

        if not all(
            isinstance(item, str)
            for item in result["detected_anomalies"]
        ):
            raise ValueError("Anomalies must contain strings only.")

        if not isinstance(result["explanation"], str):
            raise ValueError("Invalid anomaly explanation.")

        if not isinstance(result["human_review_required"], bool):
            raise ValueError("Invalid human review flag.")

        return {
            "ai_anomaly_status": "completed",
            "anomaly_analysis": result,
            "automated_action_taken": False
        }


ai_anomaly_detection_service = AIAnomalyDetectionService()