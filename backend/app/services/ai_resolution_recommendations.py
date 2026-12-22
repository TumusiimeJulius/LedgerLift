import json
import re

from app.services.openai_service import cohere_service


class AIResolutionRecommendationsService:

    SYSTEM_PROMPT = """
    You are LedgerLift's AI resolution recommendations assistant.

    Analyse invoice discrepancies, verification results and the
    existing resolution proposal.

    Provide practical recommendations for resolving identified issues.

    IMPORTANT RULES:
    - Use only the supplied evidence.
    - Never invent financial information.
    - Never change invoice or payment amounts.
    - Never authorize or initiate payments.
    - Never approve invoices.
    - Never claim that fraud is proven.
    - Do not recommend automatic financial adjustments.
    - Require human review for financial corrections or uncertain cases.
    - Distinguish confirmed findings from matters requiring verification.

    Return ONLY valid JSON with:
    resolution_summary (string),
    recommended_actions (array of strings),
    evidence_to_verify (array of strings),
    human_review_required (boolean).
    """

    def recommend_resolution(self, evidence: dict) -> dict:

        if not isinstance(evidence, dict) or not evidence:
            raise ValueError(
                "Resolution evidence must be a non-empty dictionary."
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
                "AI returned invalid resolution recommendation JSON."
            ) from exc

        if not isinstance(result, dict):
            raise ValueError(
                "AI resolution recommendations must be a JSON object."
            )

        required_fields = {
            "resolution_summary",
            "recommended_actions",
            "evidence_to_verify",
            "human_review_required"
        }

        if not required_fields.issubset(result):
            raise ValueError(
                "AI resolution recommendations are missing required fields."
            )

        if not isinstance(result["resolution_summary"], str):
            raise ValueError("Invalid resolution summary.")

        for field in (
            "recommended_actions",
            "evidence_to_verify"
        ):
            if (
                not isinstance(result[field], list)
                or not all(
                    isinstance(item, str)
                    for item in result[field]
                )
            ):
                raise ValueError(f"Invalid {field}.")

        if not isinstance(result["human_review_required"], bool):
            raise ValueError("Invalid human review flag.")

        return {
            "ai_resolution_status": "completed",
            "ai_resolution_recommendations": result,
            "automated_action_taken": False
        }


ai_resolution_recommendations_service = (
    AIResolutionRecommendationsService()
)