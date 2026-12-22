
from datetime import datetime, timezone


class WorkflowEngine:

    @staticmethod
    def determine_next_action(
        verification_result: dict,
        matching_result: dict,
        policy_result: dict,
        decision_result: dict,
        risk_result: dict
    ) -> dict:

        if not verification_result.get("is_valid", False):
            return {
                "workflow_status": "blocked",
                "next_action": "correct_invoice_data",
                "assigned_to": "finance_user",
                "reason": "Invoice verification failed."
            }

        if risk_result.get("human_review_required", False):
            return {
                "workflow_status": "escalated",
                "next_action": "human_risk_review",
                "assigned_to": "approver",
                "reason": "Invoice risk assessment requires human review."
            }

        if policy_result.get("requires_approval", False):
            return {
                "workflow_status": "awaiting_approval",
                "next_action": "request_financial_approval",
                "assigned_to": "approver",
                "reason": "Financial policy requires approval."
            }

        if decision_result.get("automatic_resolution_allowed", False):
            return {
                "workflow_status": "ready_for_processing",
                "next_action": "process_approved_invoice",
                "assigned_to": "autonomous_agent",
                "reason": "Invoice passed the available verification and decision checks."
            }

        if matching_result.get("discrepancy_count", 0) > 0:
            return {
                "workflow_status": "investigation_required",
                "next_action": "investigate_discrepancies",
                "assigned_to": "finance_user",
                "reason": "Invoice discrepancies require investigation."
            }

        return {
            "workflow_status": "manual_review",
            "next_action": "manual_invoice_review",
            "assigned_to": "finance_user",
            "reason": "The workflow could not determine a safe automatic action."
        }

    @staticmethod
    def create_workflow_record(
        invoice_id: int,
        workflow_result: dict
    ) -> dict:

        return {
            "invoice_id": invoice_id,
            "workflow_status": workflow_result["workflow_status"],
            "next_action": workflow_result["next_action"],
            "assigned_to": workflow_result["assigned_to"],
            "reason": workflow_result["reason"],
            "created_at": datetime.now(timezone.utc).isoformat()
        }


workflow_engine = WorkflowEngine()
