from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class PurchaseOrderItemCreate(BaseModel):
    item_description: str
    product_code: str | None = None
    quantity: Decimal
    unit_price: Decimal
    tax_rate: Decimal = Decimal("0.00")
    line_total: Decimal


class PurchaseOrderItemResponse(BaseModel):
    id: int
    purchase_order_id: int
    item_description: str
    product_code: str | None
    quantity: Decimal
    unit_price: Decimal
    tax_rate: Decimal
    line_total: Decimal

    model_config = ConfigDict(from_attributes=True)