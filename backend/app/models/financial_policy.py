from sqlalchemy import Boolean, Column, DateTime, Integer, JSON, String, Text
from sqlalchemy.sql import func

from app.database.connection import Base


class FinancialPolicy(Base):
    __tablename__ = "financial_policies"

    id = Column(Integer, primary_key=True, index=True)
    policy_name = Column(String(200), nullable=False)
    policy_category = Column(String(100), nullable=False)
    description = Column(Text, nullable=False)
    policy_rules = Column(JSON, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())