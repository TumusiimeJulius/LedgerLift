
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.approval import Approval
from app.models.invoice import Invoice
from app.models.user import User
from app.schemas.approval import (
    ApprovalCreate,
    ApprovalDecision,
    ApprovalResponse,
)

router = APIRouter(tags=["Approvals"])


def get_approval_or_404(approval_id: int, db: Session):
    approval = db.query(Approval).filter(
        Approval.id == approval_id
    ).first()

    if not approval:
        raise HTTPException(
            status_code=404,
            detail="Approval not found",
        )

    return approval


def get_invoice_or_404(invoice_id: int, db: Session):
    invoice = db.query(Invoice).filter(
        Invoice.id == invoice_id
    ).first()

    if not invoice:
        raise HTTPException(
            status_code=404,
            detail="Invoice not found",
        )

    return invoice


@router.post("/", response_model=ApprovalResponse, status_code=201)
def request_approval(
    data: ApprovalCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_invoice_or_404(data.invoice_id, db)

    approval_type = data.approval_type.strip()

    if not approval_type:
        raise HTTPException(
            status_code=400,
            detail="Approval type cannot be empty",
        )

    approval = Approval(
        invoice_id=data.invoice_id,
        approval_type=approval_type,
        decision_comment=data.decision_comment,
        requested_by=current_user.id,
        approval_status="Pending",
    )

    try:
        db.add(approval)
        db.commit()
        db.refresh(approval)
        return approval

    except Exception:
        db.rollback()
        raise


@router.get("/", response_model=list[ApprovalResponse])
def list_approvals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Approval)
        .order_by(Approval.id.desc())
        .all()
    )


@router.get("/{approval_id}", response_model=ApprovalResponse)
def get_approval(
    approval_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_approval_or_404(approval_id, db)


@router.put("/{approval_id}", response_model=ApprovalResponse)
def update_approval(
    approval_id: int,
    data: ApprovalCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    approval = get_approval_or_404(approval_id, db)

    if approval.approval_status != "Pending":
        raise HTTPException(
            status_code=409,
            detail="Only pending approvals can be edited",
        )

    get_invoice_or_404(data.invoice_id, db)

    approval_type = data.approval_type.strip()

    if not approval_type:
        raise HTTPException(
            status_code=400,
            detail="Approval type cannot be empty",
        )

    approval.invoice_id = data.invoice_id
    approval.approval_type = approval_type
    approval.decision_comment = data.decision_comment

    try:
        db.commit()
        db.refresh(approval)
        return approval

    except Exception:
        db.rollback()
        raise


@router.delete("/{approval_id}")
def delete_approval(
    approval_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    approval = get_approval_or_404(approval_id, db)

    if approval.approval_status != "Pending":
        raise HTTPException(
            status_code=409,
            detail="Only pending approvals can be deleted",
        )

    try:
        db.delete(approval)
        db.commit()

        return {
            "message": "Approval deleted successfully",
            "approval_id": approval_id,
        }

    except Exception:
        db.rollback()
        raise


@router.patch("/{approval_id}/decision", response_model=ApprovalResponse)
def decide_approval(
    approval_id: int,
    data: ApprovalDecision,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    approval = get_approval_or_404(approval_id, db)

    if approval.approval_status != "Pending":
        raise HTTPException(
            status_code=409,
            detail="This approval has already been decided",
        )

    if data.approval_status not in {"Approved", "Rejected"}:
        raise HTTPException(
            status_code=400,
            detail="Decision must be Approved or Rejected",
        )

    invoice = get_invoice_or_404(approval.invoice_id, db)

    approval.approval_status = data.approval_status
    approval.decision_comment = data.decision_comment
    approval.approver_id = current_user.id
    approval.decided_at = datetime.now(timezone.utc)

    if data.approval_status == "Approved":
        invoice.status = "Ready for Processing"
    else:
        invoice.status = "Rejected"

    try:
        db.commit()
        db.refresh(approval)
        return approval

    except Exception:
        db.rollback()
        raise
