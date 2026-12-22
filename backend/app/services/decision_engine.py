
class DecisionEngine:

    AUTO_APPROVAL_CONFIDENCE_THRESHOLD = 0.85

    @staticmethod
    def get_confidence_level(score: float) -> str:
        if score >= 0.85:
            return "high"
        elif score >= 0.60:
            return "medium"
        return "low"

    @staticmethod
    def make_decision(
        matching_result: dict,
        discrepancy_result: list,
        policy_result: dict,
        invoice: dict,
        confidence_threshold: float = 0.85
    ) -> dict:

        if not matching_result or not invoice:
            confidence_score = 0.0

            return {
                "decision": "manual_review_required",
                "risk_level": "high",
                "automatic_resolution_allowed": False,
                "confidence_score": confidence_score,
                "confidence_level": "low",
                "reason": "Required invoice or matching information is missing.",
                "actions": ["request_missing_information"],
                "supporting_evidence": []
            }

        if policy_result.get("requires_approval", False):
            confidence_score = 0.40

            return {
                "decision": "human_approval_required",
                "risk_level": "high",
                "automatic_resolution_allowed": False,
                "confidence_score": confidence_score,
                "confidence_level": "low",
                "reason": "One or more financial policies require human approval.",
                "actions": ["escalate_for_approval"],
                "supporting_evidence": policy_result.get("violations", [])
            }

        detected = matching_result.get("discrepancies", [])

        if not detected:
            detected = discrepancy_result or []

        if not detected:
            confidence_score = 0.95
            confidence_level = DecisionEngine.get_confidence_level(
                confidence_score
            )

            automatic_allowed = (
                confidence_score >= confidence_threshold
            )

            if automatic_allowed:
                return {
                    "decision": "approve_for_processing",
                    "risk_level": "low",
                    "automatic_resolution_allowed": True,
                    "confidence_score": confidence_score,
                    "confidence_level": confidence_level,
                    "reason": (
                        "Invoice passed matching and discrepancy checks "
                        "with high decision confidence."
                    ),
                    "actions": ["mark_invoice_ready_for_processing"],
                    "supporting_evidence": []
                }

            return {
                "decision": "manual_review_required",
                "risk_level": "medium",
                "automatic_resolution_allowed": False,
                "confidence_score": confidence_score,
                "confidence_level": confidence_level,
                "reason": "Confidence is below the automatic processing threshold.",
                "actions": ["investigate_invoice"],
                "supporting_evidence": []
            }

        high_risk_types = {
            "supplier_mismatch",
            "purchase_order_mismatch",
            "goods_receipt_mismatch",
            "duplicate_invoice",
            "fraud_suspected"
        }

        for discrepancy in detected:
            if discrepancy.get("type") in high_risk_types:
                return {
                    "decision": "human_approval_required",
                    "risk_level": "high",
                    "automatic_resolution_allowed": False,
                    "confidence_score": 0.20,
                    "confidence_level": "low",
                    "reason": "A high-risk discrepancy was detected.",
                    "actions": ["escalate_for_approval"],
                    "supporting_evidence": detected
                }

        return {
            "decision": "manual_review_required",
            "risk_level": "medium",
            "automatic_resolution_allowed": False,
            "confidence_score": 0.50,
            "confidence_level": "low",
            "reason": "Discrepancies require investigation before resolution.",
            "actions": ["investigate_discrepancies"],
            "supporting_evidence": detected
        }


decision_engine = DecisionEngine()
