from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.purchase_order import PurchaseOrder
from app.models.purchase_order_item import PurchaseOrderItem
from app.models.user import User
from app.schemas.purchase_order_item import (
    PurchaseOrderItemCreate,
    PurchaseOrderItemResponse,
)

router = APIRouter()


@router.post(
    "/{purchase_order_id}/items",
    response_model=PurchaseOrderItemResponse,
    status_code=201,
)
def add_purchase_order_item(
    purchase_order_id: int,
    data: PurchaseOrderItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    purchase_order = db.query(PurchaseOrder).filter(
        PurchaseOrder.id == purchase_order_id
    ).first()

    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    item = PurchaseOrderItem(
        purchase_order_id=purchase_order_id,
        **data.model_dump(),
    )

    db.add(item)
    db.commit()
    db.refresh(item)

    return item


@router.get(
    "/{purchase_order_id}/items",
    response_model=list[PurchaseOrderItemResponse],
)
def list_purchase_order_items(
    purchase_order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    purchase_order = db.query(PurchaseOrder).filter(
        PurchaseOrder.id == purchase_order_id
    ).first()

    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    return db.query(PurchaseOrderItem).filter(
        PurchaseOrderItem.purchase_order_id == purchase_order_id
    ).all()