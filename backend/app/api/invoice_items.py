from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.invoice import Invoice
from app.models.invoice_item import InvoiceItem
from app.models.user import User
from app.schemas.invoice_item import InvoiceItemCreate, InvoiceItemResponse

router = APIRouter()


@router.post("/{invoice_id}/items", response_model=InvoiceItemResponse, status_code=201)
def add_invoice_item(
    invoice_id: int,
    data: InvoiceItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()

    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    item = InvoiceItem(invoice_id=invoice_id, **data.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)

    return item


@router.get("/{invoice_id}/items", response_model=list[InvoiceItemResponse])
def list_invoice_items(
    invoice_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()

    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    return db.query(InvoiceItem).filter(
        InvoiceItem.invoice_id == invoice_id
    ).all()