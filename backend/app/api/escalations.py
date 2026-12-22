from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.escalation import Escalation
from app.models.user import User
from app.schemas.escalation import EscalationResponse

router = APIRouter()

@router.get("/", response_model=list[EscalationResponse])
def list_escalations(
    invoice_id: int | None = Query(default=None),
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Escalation)

    if invoice_id is not None:
        query = query.filter(Escalation.invoice_id == invoice_id)

    if status is not None:
        query = query.filter(Escalation.status == status)

    return query.order_by(Escalation.id.asc()).all()

@router.get("/{escalation_id}", response_model=EscalationResponse)
def get_escalation(
    escalation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    escalation = db.query(Escalation).filter(
        Escalation.id == escalation_id
    ).first()

    if not escalation:
        raise HTTPException(
            status_code=404,
            detail="Escalation not found"
        )

    return escalation