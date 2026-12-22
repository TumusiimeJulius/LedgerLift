from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class InvoiceCreate(BaseModel):
    invoice_number: str
    supplier_id: int
    purchase_order_id: int | None = None
    invoice_date: date
    due_date: date | None = None
    currency: str = "UGX"
    subtotal: Decimal
    tax_amount: Decimal = Decimal("0.00")
    total_amount: Decimal
    status: str = "Pending"


class InvoiceResponse(BaseModel):
    id: int
    invoice_number: str
    supplier_id: int
    purchase_order_id: int | None
    invoice_date: date
    due_date: date | None
    currency: str
    subtotal: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    status: str
    document_path: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)