from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class PurchaseOrderCreate(BaseModel):
    po_number: str
    supplier_id: int
    order_date: date
    expected_delivery_date: date | None = None
    currency: str = "UGX"
    total_amount: Decimal
    status: str = "Pending"


class PurchaseOrderResponse(BaseModel):
    id: int
    po_number: str
    supplier_id: int
    order_date: date
    expected_delivery_date: date | None
    currency: str
    total_amount: Decimal
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)