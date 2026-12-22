from pydantic import BaseModel, ConfigDict


class GoodsReceiptItemCreate(BaseModel):
    purchase_order_item_id: int | None = None
    item_description: str
    ordered_quantity: float
    received_quantity: float
    accepted_quantity: float
    rejected_quantity: float = 0


class GoodsReceiptItemResponse(BaseModel):
    id: int
    goods_receipt_id: int
    purchase_order_item_id: int | None
    item_description: str
    ordered_quantity: float
    received_quantity: float
    accepted_quantity: float
    rejected_quantity: float

    model_config = ConfigDict(from_attributes=True)