from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.goods_receipt import GoodsReceipt
from app.models.goods_receipt_item import GoodsReceiptItem
from app.models.user import User
from app.schemas.goods_receipt_item import (
    GoodsReceiptItemCreate,
    GoodsReceiptItemResponse,
)

router = APIRouter()


@router.post(
    "/{receipt_id}/items",
    response_model=GoodsReceiptItemResponse,
    status_code=201,
)
def add_goods_receipt_item(
    receipt_id: int,
    data: GoodsReceiptItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    receipt = db.query(GoodsReceipt).filter(
        GoodsReceipt.id == receipt_id
    ).first()

    if not receipt:
        raise HTTPException(status_code=404, detail="Goods receipt not found")

    item = GoodsReceiptItem(
        goods_receipt_id=receipt_id,
        **data.model_dump(),
    )

    db.add(item)
    db.commit()
    db.refresh(item)

    return item


@router.get(
    "/{receipt_id}/items",
    response_model=list[GoodsReceiptItemResponse],
)
def list_goods_receipt_items(
    receipt_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    receipt = db.query(GoodsReceipt).filter(
        GoodsReceipt.id == receipt_id
    ).first()

    if not receipt:
        raise HTTPException(status_code=404, detail="Goods receipt not found")

    return db.query(GoodsReceiptItem).filter(
        GoodsReceiptItem.goods_receipt_id == receipt_id
    ).all()