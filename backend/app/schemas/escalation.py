from datetime import datetime
from pydantic import BaseModel, ConfigDict


class EscalationResponse(BaseModel):
    id: int
    invoice_id: int
    discrepancy_id: int | None
    assigned_role: str
    assigned_to: int | None
    reason: str
    priority: str
    status: str
    created_at: datetime
    resolved_at: datetime | None

    model_config = ConfigDict(from_attributes=True)