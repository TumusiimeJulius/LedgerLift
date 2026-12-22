
from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict


class DiscrepancyCreate(BaseModel):
    invoice_id: int
    discrepancy_type: str
    severity: str
    expected_value: str | Decimal | None = None
    actual_value: str | Decimal | None = None
    difference_amount: Decimal | None = None
    description: str
    evidence: dict[str, Any] | None = None


class DiscrepancyResponse(BaseModel):
    id: int
    invoice_id: int
    discrepancy_type: str
    severity: str
    expected_value: str | None
    actual_value: str | None
    difference_amount: Decimal | None
    description: str
    evidence: dict[str, Any] | None
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
