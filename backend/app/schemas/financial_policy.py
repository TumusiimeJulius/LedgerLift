from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class FinancialPolicyCreate(BaseModel):
    policy_name: str
    policy_category: str
    description: str
    policy_rules: dict[str, Any]
    is_active: bool = True


class FinancialPolicyResponse(BaseModel):
    id: int
    policy_name: str
    policy_category: str
    description: str
    policy_rules: dict[str, Any]
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)