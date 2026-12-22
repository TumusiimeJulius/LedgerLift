
import json
import re

from app.services.openai_service import cohere_service


class RiskAssessmentService:

    AI_SYSTEM_PROMPT = """
    You are LedgerLift's AI financial risk assessment assistant.

    Assess financial transaction risk using ONLY the supplied evidence.

    Consider:
    - Severity of discrepancies
    - Confirmed duplicate detection results
    - Financial policy violations
    - Inconsistencies in supplied transaction information

    Rules:
    - Never invent transaction history.
    - Never assume fraud is proven.
    - Do not invent missing evidence.
    - Do not treat missing information alone as proof of fraud.
    - Explain the evidence supporting your assessment.
    - Recommend human review when justified.

    Return ONLY valid JSON containing:
    risk_score (integer from 0 to 100),
    risk_level (low, medium, high, critical),
    risk_factors (array of strings),
    explanation (string),
    human_review_required (boolean).
    """

    @staticmethod
    def assess_risk(
        discrepancies: list,
        duplicate_result: dict,
        policy_result: dict
    ) -> dict:

        risk_score = 0
        risk_factors = []

        severity_scores = {
            "low": 10,
            "medium": 25,
            "high": 40,
            "critical": 50
        }

        for discrepancy in discrepancies:
            severity = str(
                discrepancy.get("severity", "medium")
            ).lower()

            score = severity_scores.get(severity, 25)

            risk_score += score

            risk_factors.append({
                "factor": discrepancy.get("type", "unknown"),
                "severity": severity,
                "score": score,
                "description": discrepancy.get("description")
            })

        if duplicate_result.get("duplicate_detected", False):
            risk_score += 50

            risk_factors.append({
                "factor": "duplicate_invoice",
                "severity": "critical",
                "score": 50,
                "description": (
                    "A possible duplicate invoice was detected."
                )
            })

        if policy_result.get("requires_approval", False):
            risk_score += 30

            risk_factors.append({
                "factor": "policy_violation",
                "severity": "high",
                "score": 30,
                "description": (
                    "Financial policy requires human approval."
                )
            })

        risk_score = min(risk_score, 100)

        if risk_score >= 75:
            risk_level = "critical"
        elif risk_score >= 50:
            risk_level = "high"
        elif risk_score >= 25:
            risk_level = "medium"
        else:
            risk_level = "low"

        risk_result = {
            "risk_score": risk_score,
            "risk_level": risk_level,
            "risk_factors": risk_factors,
            "human_review_required": (
                risk_level in ("high", "critical")
            )
        }

        evidence = {
            "discrepancies": discrepancies,
            "duplicate_detection": duplicate_result,
            "policy_assessment": policy_result,
            "deterministic_risk_assessment": risk_result
        }

        try:
            response = cohere_service.generate_response(
                system_prompt=RiskAssessmentService.AI_SYSTEM_PROMPT,
                user_prompt=json.dumps(evidence, default=str)
            )

            cleaned_response = re.sub(
                r"^```(?:json)?\s*|\s*```$",
                "",
                response.strip(),
                flags=re.IGNORECASE
            )

            ai_result = json.loads(cleaned_response)

            if not isinstance(ai_result, dict):
                raise ValueError("Invalid AI risk assessment.")

            if (
                isinstance(ai_result.get("risk_score"), bool)
                or not isinstance(ai_result.get("risk_score"), int)
                or not 0 <= ai_result["risk_score"] <= 100
            ):
                raise ValueError("Invalid AI risk score.")

            if ai_result.get("risk_level") not in (
                "low", "medium", "high", "critical"
            ):
                raise ValueError("Invalid AI risk level.")

            if not isinstance(ai_result.get("risk_factors"), list):
                raise ValueError("Invalid AI risk factors.")

            if not all(
                isinstance(item, str)
                for item in ai_result["risk_factors"]
            ):
                raise ValueError("Invalid AI risk factor entries.")

            if not isinstance(ai_result.get("explanation"), str):
                raise ValueError("Invalid AI explanation.")

            if not isinstance(
                ai_result.get("human_review_required"), bool
            ):
                raise ValueError("Invalid AI review recommendation.")

            risk_result["ai_risk_assessment_status"] = "completed"
            risk_result["ai_risk_assessment"] = ai_result

        except Exception as ai_error:
            risk_result["ai_risk_assessment_status"] = "failed"
            risk_result["ai_risk_assessment_error"] = str(ai_error)

        return risk_result


risk_assessment_service = RiskAssessmentService()
