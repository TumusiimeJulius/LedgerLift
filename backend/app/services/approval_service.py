
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.approval import Approval
from app.models.invoice import Invoice


class ApprovalService:

    @staticmethod
    def request_approval(
        db: Session,
        invoice_id: int,
        approval_type: str,
        requested_by: int | None = None,
        approver_id: int | None = None
    ) -> Approval:

        invoice = db.query(Invoice).filter(
            Invoice.id == invoice_id
        ).first()

        if not invoice:
            raise ValueError("Invoice not found.")

        existing_request = db.query(Approval).filter(
            Approval.invoice_id == invoice_id,
            Approval.approval_type == approval_type,
            Approval.approval_status == "Pending"
        ).first()

        if existing_request:
            return existing_request

        approval = Approval(
            invoice_id=invoice_id,
            requested_by=requested_by,
            approver_id=approver_id,
            approval_type=approval_type,
            approval_status="Pending",
            requested_at=datetime.now(timezone.utc)
        )

        db.add(approval)
        db.commit()
        db.refresh(approval)

        return approval

    @staticmethod
    def decide_approval(
        db: Session,
        approval_id: int,
        approver_id: int,
        decision: str,
        decision_comment: str | None = None
    ) -> Approval:

        approval = db.query(Approval).filter(
            Approval.id == approval_id
        ).first()

        if not approval:
            raise ValueError("Approval request not found.")

        if approval.approval_status != "Pending":
            raise ValueError("This approval request has already been decided.")

        normalized_decision = decision.strip().lower()

        if normalized_decision not in ("approved", "rejected"):
            raise ValueError("Decision must be Approved or Rejected.")

        approval.approver_id = approver_id
        approval.approval_status = normalized_decision.capitalize()
        approval.decision_comment = decision_comment
        approval.decided_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(approval)

        return approval

    @staticmethod
    def get_pending_approvals(
        db: Session,
        approver_id: int | None = None
    ) -> list:

        query = db.query(Approval).filter(
            Approval.approval_status == "Pending"
        )

        if approver_id is not None:
            query = query.filter(
                Approval.approver_id == approver_id
            )

        return query.order_by(
            Approval.requested_at.asc()
        ).all()


approval_service = ApprovalService()
