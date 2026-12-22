from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class GoodsReceiptCreate(BaseModel):
    receipt_number: str
    purchase_order_id: int
    supplier_id: int
    receipt_date: date
    total_received_quantity: float = 0
    status: str = "Pending"
    notes: str | None = None


class GoodsReceiptResponse(BaseModel):
    id: int
    receipt_number: str
    purchase_order_id: int
    supplier_id: int
    receipt_date: date
    received_by: int | None
    total_received_quantity: float
    status: str
    notes: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)