
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.invoice import Invoice
from app.models.discrepancy import Discrepancy
from app.models.user import User
from app.schemas.discrepancy import DiscrepancyCreate, DiscrepancyResponse
from app.services.escalation_service import escalation_service

router = APIRouter()


@router.post("/", response_model=DiscrepancyResponse, status_code=201)
def create_discrepancy(
    data: DiscrepancyCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = db.query(Invoice).filter(
        Invoice.id == data.invoice_id
    ).first()

    if not invoice:
        raise HTTPException(
            status_code=404,
            detail="Invoice not found"
        )

    discrepancy_data = data.model_dump()

    if discrepancy_data.get("expected_value") is not None:
        discrepancy_data["expected_value"] = str(
            discrepancy_data["expected_value"]
        )

    if discrepancy_data.get("actual_value") is not None:
        discrepancy_data["actual_value"] = str(
            discrepancy_data["actual_value"]
        )

    discrepancy = Discrepancy(**discrepancy_data)

    try:
        db.add(discrepancy)
        db.flush()

        # Automatically determine the responsible officer
        # and create the escalation.
        escalation_service.create_escalations(
            db=db,
            invoice_id=invoice.id,
            discrepancies=[discrepancy]
        )

        db.commit()
        db.refresh(discrepancy)

    except Exception:
        db.rollback()
        raise

    return discrepancy


@router.get("/", response_model=list[DiscrepancyResponse])
def list_discrepancies(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(Discrepancy).all()


@router.get("/{discrepancy_id}", response_model=DiscrepancyResponse)
def get_discrepancy(
    discrepancy_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    discrepancy = db.query(Discrepancy).filter(
        Discrepancy.id == discrepancy_id
    ).first()

    if not discrepancy:
        raise HTTPException(
            status_code=404,
            detail="Discrepancy not found"
        )

    return discrepancy
