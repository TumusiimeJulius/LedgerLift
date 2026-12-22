
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.goods_receipt import GoodsReceipt
from app.models.purchase_order import PurchaseOrder
from app.models.invoice import Invoice
from app.models.user import User
from app.schemas.goods_receipt import (
    GoodsReceiptCreate,
    GoodsReceiptResponse,
)

router = APIRouter()


def check_receipt_payment(receipt, db):
    invoices = (
        db.query(Invoice)
        .filter(
            Invoice.purchase_order_id == receipt.purchase_order_id
        )
        .all()
    )

    if not invoices:
        return {
            "eligible": False,
            "message": "No invoice is linked to this purchase order.",
        }

    paid_invoice = any(
        str(invoice.status).strip().lower() == "paid"
        for invoice in invoices
    )

    if not paid_invoice:
        return {
            "eligible": False,
            "message": "The associated invoice must be fully paid before printing.",
        }

    return {
        "eligible": True,
        "message": "Payment confirmed. Receipt can be printed.",
    }


@router.post("/", response_model=GoodsReceiptResponse, status_code=201)
def create_goods_receipt(
    data: GoodsReceiptCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = db.query(GoodsReceipt).filter(
        GoodsReceipt.receipt_number == data.receipt_number
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Receipt number already exists.",
        )

    purchase_order = db.query(PurchaseOrder).filter(
        PurchaseOrder.id == data.purchase_order_id
    ).first()

    if not purchase_order:
        raise HTTPException(
            status_code=404,
            detail="Purchase order not found.",
        )

    if purchase_order.supplier_id != data.supplier_id:
        raise HTTPException(
            status_code=400,
            detail="Selected supplier does not match the purchase order.",
        )

    receipt = GoodsReceipt(
        **data.model_dump(),
        received_by=current_user.id,
    )

    db.add(receipt)
    db.commit()
    db.refresh(receipt)

    return receipt


@router.get("/", response_model=list[GoodsReceiptResponse])
def list_goods_receipts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(GoodsReceipt)
        .order_by(GoodsReceipt.id.desc())
        .all()
    )


@router.get("/{receipt_id}/print-eligibility")
def get_print_eligibility(
    receipt_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    receipt = db.query(GoodsReceipt).filter(
        GoodsReceipt.id == receipt_id
    ).first()

    if not receipt:
        raise HTTPException(
            status_code=404,
            detail="Goods receipt not found.",
        )

    return check_receipt_payment(receipt, db)


@router.get("/{receipt_id}", response_model=GoodsReceiptResponse)
def get_goods_receipt(
    receipt_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    receipt = db.query(GoodsReceipt).filter(
        GoodsReceipt.id == receipt_id
    ).first()

    if not receipt:
        raise HTTPException(
            status_code=404,
            detail="Goods receipt not found.",
        )

    return receipt
