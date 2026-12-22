from pydantic import BaseModel, ConfigDict


class UserPreferenceUpdate(BaseModel):
    email_notifications: bool = True
    system_notifications: bool = True
    discrepancy_alerts: bool = True
    approval_alerts: bool = True
    fraud_alerts: bool = True


class UserPreferenceResponse(UserPreferenceUpdate):
    id: int
    user_id: int

    model_config = ConfigDict(from_attributes=True)