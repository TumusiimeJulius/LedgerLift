
from sqlalchemy import Column, DateTime, ForeignKey, Integer, JSON, Numeric, String, Text
from sqlalchemy.sql import func

from app.database.connection import Base


class Discrepancy(Base):
    __tablename__ = "discrepancies"

    id = Column(Integer, primary_key=True, index=True)
    invoice_id = Column(Integer, ForeignKey("invoices.id"), nullable=False)
    discrepancy_type = Column(String(100), nullable=False)
    severity = Column(String(50), default="medium", nullable=False)
    expected_value = Column(String(255), nullable=True)
    actual_value = Column(String(255), nullable=True)
    difference_amount = Column(Numeric(18, 2), nullable=True)
    description = Column(Text, nullable=False)
    evidence = Column(JSON, nullable=True)
    status = Column(String(50), default="open", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
