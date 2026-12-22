from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.sql import func

from app.database.connection import Base


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)

    invoice_id = Column(
        Integer,
        ForeignKey("invoices.id"),
        nullable=False,
        index=True,
    )

    payment_reference = Column(
        String(100),
        unique=True,
        nullable=True,
    )

    amount = Column(Numeric(18, 2), nullable=False)
    currency = Column(String(10), nullable=False)

    payment_method = Column(String(50), nullable=False)
    payment_status = Column(
        String(50),
        nullable=False,
        default="Pending",
    )

    transaction_reference = Column(String(150), nullable=True)

    initiated_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True,
    )

    processed_at = Column(DateTime(timezone=True), nullable=True)
    failure_reason = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )