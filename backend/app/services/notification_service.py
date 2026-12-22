
from sqlalchemy.orm import Session

from app.models.notification import Notification


class NotificationService:

    @staticmethod
    def create_notification(
        db: Session,
        user_id: int,
        title: str,
        message: str,
        notification_type: str,
        related_entity_type: str | None = None,
        related_entity_id: int | None = None
    ) -> Notification:

        notification = Notification(
            user_id=user_id,
            title=title,
            message=message,
            notification_type=notification_type,
            is_read=False,
            related_entity_type=related_entity_type,
            related_entity_id=related_entity_id
        )

        db.add(notification)
        db.commit()
        db.refresh(notification)

        return notification


notification_service = NotificationService()
