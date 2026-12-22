from sqlalchemy import Boolean, Column, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import relationship

from app.database.connection import Base


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )

    email_notifications = Column(Boolean, default=True, nullable=False)
    system_notifications = Column(Boolean, default=True, nullable=False)
    discrepancy_alerts = Column(Boolean, default=True, nullable=False)
    approval_alerts = Column(Boolean, default=True, nullable=False)
    fraud_alerts = Column(Boolean, default=True, nullable=False)

    user = relationship("User", backref="preferences")

    __table_args__ = (
        UniqueConstraint("user_id", name="uq_user_preference_user"),
    )