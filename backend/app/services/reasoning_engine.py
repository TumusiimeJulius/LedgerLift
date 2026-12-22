import json
import re

from app.services.openai_service import cohere_service


class ReasoningEngine:

    AI_SYSTEM_PROMPT = """
    You are LedgerLift's AI investigation assistant.

    Analyse the supplied invoice investigation evidence.

    Your responsibilities:
    - Explain identified discrepancies.
    - Identify evidence requiring further investigation.
    - Explain possible financial risks.
    - Suggest appropriate investigation steps.
    - Distinguish confirmed facts from uncertain findings.

    Rules:
    - Use only the supplied evidence.
    - Never invent financial information.
    - Never claim fraud is proven.
    - Never invent missing transaction history.
    - Do not approve payments or modify financial records.
    - Recommendations are advisory and require human oversight.

    Return ONLY valid JSON containing:
    investigation_summary (string),
    key_findings (array of strings),
    recommended_actions (array of strings),
    investigation_priority (low, medium, high, critical),
    human_review_required (boolean).
    """

    @staticmethod
    def explain_decision(
        verification_result: dict,
        matching_result: dict,
        policy_result: dict,
        discrepancy_result: list,
        risk_result: dict,
        decision_result: dict,
        resolution_result: dict
    ) -> dict:

        explanations = []

        if verification_result.get("is_valid"):
            explanations.append(
                "Invoice verification passed."
            )
        else:
            explanations.append(
                "Invoice verification failed. "
                "The invoice requires correction."
            )

        if matching_result.get("matching_status") == "matched":
            explanations.append(
                "The invoice matches the purchase order and goods receipt."
            )
        else:
            explanations.append(
                "The three-way matching process identified discrepancies."
            )

        if policy_result.get("policy_status") == "compliant":
            explanations.append(
                "The invoice passed the active financial policy checks."
            )
        else:
            explanations.append(
                "Financial policy violations were identified."
            )

        explanations.append(
            f"Detected discrepancies: {len(discrepancy_result)}."
        )

        explanations.append(
            f"Assessed financial risk: "
            f"{risk_result.get('risk_level', 'unknown')}."
        )

        explanations.append(
            f"Agent decision: "
            f"{decision_result.get('decision', 'unknown')}."
        )

        explanations.append(
            f"Proposed resolution status: "
            f"{resolution_result.get('resolution_status', 'unknown')}."
        )

        result = {
            "reasoning_summary": " ".join(explanations),
            "decision": decision_result.get("decision"),
            "risk_level": risk_result.get("risk_level"),
            "evidence": {
                "verification": verification_result,
                "matching": matching_result,
                "policy": policy_result,
                "discrepancies": discrepancy_result,
                "risk": risk_result,
                "decision": decision_result,
                "resolution": resolution_result
            }
        }

        try:
            response = cohere_service.generate_response(
                system_prompt=ReasoningEngine.AI_SYSTEM_PROMPT,
                user_prompt=json.dumps(result["evidence"], default=str)
            )

            cleaned_response = re.sub(
                r"^```(?:json)?\s*|\s*```$",
                "",
                response.strip(),
                flags=re.IGNORECASE
            )

            ai_result = json.loads(cleaned_response)

            required_fields = {
                "investigation_summary",
                "key_findings",
                "recommended_actions",
                "investigation_priority",
                "human_review_required"
            }

            if not isinstance(ai_result, dict):
                raise ValueError("Invalid AI investigation response.")

            if not required_fields.issubset(ai_result):
                raise ValueError("AI investigation response is incomplete.")

            if not isinstance(ai_result["investigation_summary"], str):
                raise ValueError("Invalid investigation summary.")

            if not isinstance(ai_result["key_findings"], list):
                raise ValueError("Invalid investigation findings.")

            if not isinstance(ai_result["recommended_actions"], list):
                raise ValueError("Invalid recommended actions.")

            if ai_result["investigation_priority"] not in (
                "low", "medium", "high", "critical"
            ):
                raise ValueError("Invalid investigation priority.")

            if not isinstance(ai_result["human_review_required"], bool):
                raise ValueError("Invalid human review recommendation.")

            result["ai_investigation_status"] = "completed"
            result["ai_investigation"] = ai_result

        except Exception as ai_error:
            result["ai_investigation_status"] = "failed"
            result["ai_investigation_error"] = str(ai_error)

        return result


reasoning_engine = ReasoningEngine()