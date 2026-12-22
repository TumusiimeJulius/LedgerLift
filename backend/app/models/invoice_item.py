from sqlalchemy import Column, ForeignKey, Integer, Numeric, String, Text
from app.database.connection import Base


class InvoiceItem(Base):
    __tablename__ = "invoice_items"

    id = Column(Integer, primary_key=True, index=True)
    invoice_id = Column(Integer, ForeignKey("invoices.id"), nullable=False)
    item_description = Column(Text, nullable=False)
    product_code = Column(String(100), nullable=True)
    quantity = Column(Numeric(18, 2), nullable=False)
    unit_price = Column(Numeric(18, 2), nullable=False)
    tax_rate = Column(Numeric(8, 4), default=0, nullable=False)
    line_total = Column(Numeric(18, 2), nullable=False)