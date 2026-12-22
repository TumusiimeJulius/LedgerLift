
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class PaymentCreate(BaseModel):
    invoice_id: int
    amount: Decimal = Field(gt=0)
    currency: str = Field(min_length=3, max_length=10)
    payment_method: str = Field(min_length=2, max_length=50)


class PaymentStatusUpdate(BaseModel):
    payment_status: str = Field(
        pattern="^(Completed|Failed)$"
    )
    transaction_reference: str | None = Field(
        default=None,
        max_length=150
    )
    failure_reason: str | None = None


class PaymentResponse(BaseModel):
    id: int
    invoice_id: int
    payment_reference: str | None
    amount: Decimal
    currency: str
    payment_method: str
    payment_status: str
    transaction_reference: str | None
    initiated_by: int | None
    processed_at: datetime | None
    failure_reason: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
