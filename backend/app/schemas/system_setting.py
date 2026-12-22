
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class SystemSettingUpdate(BaseModel):
    setting_value: Any
    description: str | None = Field(default=None, max_length=500)


class SystemSettingResponse(BaseModel):
    id: int
    setting_key: str
    setting_value: Any
    description: str | None
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
