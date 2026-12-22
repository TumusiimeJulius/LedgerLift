from sqlalchemy import Column, ForeignKey, Integer, Numeric, String, Text

from app.database.connection import Base


class PurchaseOrderItem(Base):
    __tablename__ = "purchase_order_items"

    id = Column(Integer, primary_key=True, index=True)
    purchase_order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    item_description = Column(Text, nullable=False)
    product_code = Column(String(100), nullable=True)
    quantity = Column(Numeric(18, 2), nullable=False)
    unit_price = Column(Numeric(18, 2), nullable=False)
    tax_rate = Column(Numeric(8, 4), default=0, nullable=False)
    line_total = Column(Numeric(18, 2), nullable=False)