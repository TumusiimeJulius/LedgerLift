
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.purchase_order import PurchaseOrder
from app.models.user import User
from app.schemas.purchase_order import (
    PurchaseOrderCreate,
    PurchaseOrderResponse,
)

router = APIRouter()


@router.post("/", response_model=PurchaseOrderResponse, status_code=201)
def create_purchase_order(
    data: PurchaseOrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = db.query(PurchaseOrder).filter(
        PurchaseOrder.po_number == data.po_number
    ).first()

    if existing:
        raise HTTPException(status_code=409, detail="PO number already exists")

    purchase_order = PurchaseOrder(**data.model_dump())
    db.add(purchase_order)
    db.commit()
    db.refresh(purchase_order)

    return purchase_order


@router.get("/", response_model=list[PurchaseOrderResponse])
def list_purchase_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(PurchaseOrder).all()


@router.get("/{purchase_order_id}", response_model=PurchaseOrderResponse)
def get_purchase_order(
    purchase_order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    purchase_order = db.query(PurchaseOrder).filter(
        PurchaseOrder.id == purchase_order_id
    ).first()

    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    return purchase_order


@router.put("/{purchase_order_id}", response_model=PurchaseOrderResponse)
def update_purchase_order(
    purchase_order_id: int,
    data: PurchaseOrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    purchase_order = db.query(PurchaseOrder).filter(
        PurchaseOrder.id == purchase_order_id
    ).first()

    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    existing = db.query(PurchaseOrder).filter(
        PurchaseOrder.po_number == data.po_number,
        PurchaseOrder.id != purchase_order_id
    ).first()

    if existing:
        raise HTTPException(status_code=409, detail="PO number already exists")

    for field, value in data.model_dump().items():
        setattr(purchase_order, field, value)

    try:
        db.commit()
        db.refresh(purchase_order)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Unable to update purchase order because related records may depend on it."
        )

    return purchase_order


@router.delete("/{purchase_order_id}")
def delete_purchase_order(
    purchase_order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    purchase_order = db.query(PurchaseOrder).filter(
        PurchaseOrder.id == purchase_order_id
    ).first()

    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    try:
        db.delete(purchase_order)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This purchase order cannot be deleted because other records depend on it."
        )

    return {"message": "Purchase order deleted successfully"}
