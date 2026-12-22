from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict


class ReconciliationCreate(BaseModel):
    invoice_id: int
    discrepancy_id: int | None = None
    resolution_type: str
    original_amount: Decimal | None = None
    adjusted_amount: Decimal | None = None
    explanation: str
    supporting_evidence: dict[str, Any] | None = None


class ReconciliationResponse(BaseModel):
    id: int
    invoice_id: int
    discrepancy_id: int | None
    resolution_type: str
    resolution_status: str
    original_amount: Decimal | None
    adjusted_amount: Decimal | None
    explanation: str
    supporting_evidence: dict[str, Any] | None
    resolved_by: int | None
    created_at: datetime
    completed_at: datetime | None

    model_config = ConfigDict(from_attributes=True)