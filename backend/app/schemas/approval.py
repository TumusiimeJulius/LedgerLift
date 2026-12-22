from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ApprovalCreate(BaseModel):
    invoice_id: int
    approval_type: str
    decision_comment: str | None = None


class ApprovalDecision(BaseModel):
    approval_status: str
    decision_comment: str | None = None


class ApprovalResponse(BaseModel):
    id: int
    invoice_id: int
    requested_by: int | None
    approver_id: int | None
    approval_type: str
    approval_status: str
    decision_comment: str | None
    requested_at: datetime
    decided_at: datetime | None

    model_config = ConfigDict(from_attributes=True)