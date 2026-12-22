
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.system_setting import SystemSetting
from app.models.user import User
from app.schemas.system_setting import (
    SystemSettingResponse,
    SystemSettingUpdate,
)

router = APIRouter()


@router.get("/", response_model=list[SystemSettingResponse])
def list_system_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(SystemSetting)
        .order_by(SystemSetting.id.desc())
        .all()
    )


@router.get("/{setting_key}", response_model=SystemSettingResponse)
def get_system_setting(
    setting_key: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    setting = db.query(SystemSetting).filter(
        SystemSetting.setting_key == setting_key
    ).first()

    if not setting:
        raise HTTPException(
            status_code=404,
            detail="Setting not found",
        )

    return setting


@router.put("/{setting_key}", response_model=SystemSettingResponse)
def update_system_setting(
    setting_key: str,
    data: SystemSettingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if setting_key == "decision_confidence_threshold":
        value = data.setting_value

        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not 0 <= value <= 1
        ):
            raise HTTPException(
                status_code=400,
                detail="Confidence threshold must be a number between 0 and 1.",
            )

    setting = db.query(SystemSetting).filter(
        SystemSetting.setting_key == setting_key
    ).first()

    if setting:
        setting.setting_value = data.setting_value
        setting.description = data.description
    else:
        setting = SystemSetting(
            setting_key=setting_key,
            setting_value=data.setting_value,
            description=data.description,
        )
        db.add(setting)

    db.commit()
    db.refresh(setting)

    return setting
