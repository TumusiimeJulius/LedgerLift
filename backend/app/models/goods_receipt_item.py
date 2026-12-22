from sqlalchemy import Column, ForeignKey, Integer, Numeric, String, Text

from app.database.connection import Base


class GoodsReceiptItem(Base):
    __tablename__ = "goods_receipt_items"

    id = Column(Integer, primary_key=True, index=True)
    goods_receipt_id = Column(Integer, ForeignKey("goods_receipts.id"), nullable=False)
    purchase_order_item_id = Column(Integer, ForeignKey("purchase_order_items.id"), nullable=True)
    item_description = Column(Text, nullable=False)
    product_code = Column(String(100), nullable=True)
    ordered_quantity = Column(Numeric(18, 2), nullable=True)
    received_quantity = Column(Numeric(18, 2), nullable=False)
    accepted_quantity = Column(Numeric(18, 2), nullable=True)
    rejected_quantity = Column(Numeric(18, 2), default=0, nullable=False)