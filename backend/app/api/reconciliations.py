
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.invoice import Invoice
from app.models.discrepancy import Discrepancy
from app.models.reconciliation import Reconciliation
from app.models.user import User
from app.schemas.reconciliation import (
    ReconciliationCreate,
    ReconciliationResponse,
)
from app.services.post_resolution_audit import post_resolution_auditor

router = APIRouter()


@router.post("/", response_model=ReconciliationResponse, status_code=201)
def create_reconciliation(
    data: ReconciliationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = db.query(Invoice).filter(
        Invoice.id == data.invoice_id
    ).first()

    if not invoice:
        raise HTTPException(
            status_code=404,
            detail="Invoice not found",
        )

    if data.discrepancy_id is not None:
        discrepancy = db.query(Discrepancy).filter(
            Discrepancy.id == data.discrepancy_id,
            Discrepancy.invoice_id == data.invoice_id,
        ).first()

        if not discrepancy:
            raise HTTPException(
                status_code=404,
                detail="Discrepancy not found for this invoice",
            )

    reconciliation = Reconciliation(
        **data.model_dump(),
        resolved_by=None,
        resolution_status="Proposed",
        completed_at=None,
    )

    try:
        db.add(reconciliation)
        db.commit()
        db.refresh(reconciliation)

    except Exception:
        db.rollback()
        raise

    return reconciliation


@router.post(
    "/{reconciliation_id}/complete",
    response_model=ReconciliationResponse,
)
def complete_reconciliation(
    reconciliation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reconciliation = db.query(Reconciliation).filter(
        Reconciliation.id == reconciliation_id
    ).first()

    if not reconciliation:
        raise HTTPException(
            status_code=404,
            detail="Reconciliation not found",
        )

    if reconciliation.resolution_status == "Completed":
        raise HTTPException(
            status_code=400,
            detail="Reconciliation is already completed",
        )

    if reconciliation.resolution_status != "Proposed":
        raise HTTPException(
            status_code=400,
            detail="Only proposed reconciliations can be completed",
        )

    try:
        reconciliation.resolution_status = "Completed"
        reconciliation.resolved_by = current_user.id
        reconciliation.completed_at = datetime.now(timezone.utc)

        # Automatically audit the transaction after resolution.
        audit_findings = (
            post_resolution_auditor.audit_completed_reconciliation(
                db=db,
                reconciliation=reconciliation,
            )
        )

        db.commit()
        db.refresh(reconciliation)

    except Exception:
        db.rollback()
        raise

    return reconciliation


@router.get("/", response_model=list[ReconciliationResponse])
def list_reconciliations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Reconciliation)
        .order_by(Reconciliation.id.desc())
        .all()
    )


@router.get("/{reconciliation_id}", response_model=ReconciliationResponse)
def get_reconciliation(
    reconciliation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reconciliation = db.query(Reconciliation).filter(
        Reconciliation.id == reconciliation_id
    ).first()

    if not reconciliation:
        raise HTTPException(
            status_code=404,
            detail="Reconciliation not found",
        )

    return reconciliation
