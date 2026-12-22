
from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


class AuditService:

    @staticmethod
    def record_action(
        db: Session,
        action: str,
        entity_type: str,
        entity_id: int,
        description: str,
        user_id: int | None = None,
        previous_values: dict | None = None,
        new_values: dict | None = None,
        ip_address: str | None = None
    ) -> AuditLog:

        audit_entry = AuditLog(
            user_id=user_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            description=description,
            previous_values=previous_values,
            new_values=new_values,
            ip_address=ip_address
        )

        db.add(audit_entry)
        db.commit()
        db.refresh(audit_entry)

        return audit_entry


audit_service = AuditService()
