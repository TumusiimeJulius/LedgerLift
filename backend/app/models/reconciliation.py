from sqlalchemy import Column, DateTime, ForeignKey, Integer, JSON, Numeric, String, Text
from sqlalchemy.sql import func

from app.database.connection import Base


class Reconciliation(Base):
    __tablename__ = "reconciliations"

    id = Column(Integer, primary_key=True, index=True)
    invoice_id = Column(Integer, ForeignKey("invoices.id"), nullable=False)
    discrepancy_id = Column(Integer, ForeignKey("discrepancies.id"), nullable=True)
    resolution_type = Column(String(100), nullable=False)
    resolution_status = Column(String(50), default="pending", nullable=False)
    original_amount = Column(Numeric(18, 2), nullable=True)
    adjusted_amount = Column(Numeric(18, 2), nullable=True)
    explanation = Column(Text, nullable=False)
    supporting_evidence = Column(JSON, nullable=True)
    resolved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)