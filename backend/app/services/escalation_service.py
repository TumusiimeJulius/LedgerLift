
from sqlalchemy.orm import Session

from app.models.escalation import Escalation
from app.models.user import User
from app.models.notification import Notification


class EscalationService:

    FINANCE_KEYWORDS = (
        "post_resolution",
        "amount",
        "total",
        "subtotal",
        "tax",
        "vat",
        "payment",
        "financial",
        "policy",
        "duplicate",
        "fraud",
        "currency",
        "invoice_number",
        "document",
    )

    PROCUREMENT_KEYWORDS = (
        "supplier",
        "purchase_order",
        "goods_receipt",
        "delivery",
        "quantity",
        "item",
        "procurement",
    )

    ADMIN_KEYWORDS = (
        "permission",
        "access",
        "configuration",
        "system",
        "override",
        "administrator",
        "user_role",
    )

    @staticmethod
    def determine_roles(discrepancy_type: str) -> list[str]:
        discrepancy_type = (discrepancy_type or "").lower()

        roles = []

        if any(
            keyword in discrepancy_type
            for keyword in EscalationService.FINANCE_KEYWORDS
        ):
            roles.append("finance_officer")

        if any(
            keyword in discrepancy_type
            for keyword in EscalationService.PROCUREMENT_KEYWORDS
        ):
            roles.append("procurement_officer")

        if any(
            keyword in discrepancy_type
            for keyword in EscalationService.ADMIN_KEYWORDS
        ):
            roles.append("admin")

        if not roles:
            roles.append("admin")

        return roles

    @staticmethod
    def determine_priority(severity: str) -> str:
        severity = (severity or "medium").lower()

        if severity in ("critical", "high"):
            return "high"

        if severity == "low":
            return "low"

        return "medium"

    @staticmethod
    def create_notification(
        db: Session,
        officer: User,
        invoice_id: int,
        description: str,
    ) -> None:

        notification = Notification(
            user_id=officer.id,
            title="New Finance System Escalation",
            message=(
                f"Invoice {invoice_id} requires your attention. "
                f"Issue: {description}"
            ),
            notification_type="escalation",
            related_entity_type="invoice",
            related_entity_id=invoice_id,
        )

        db.add(notification)

    @staticmethod
    def create_escalations(
        db: Session,
        invoice_id: int,
        discrepancies: list,
    ) -> list[Escalation]:

        processed_escalations = []

        for discrepancy in discrepancies:

            roles = EscalationService.determine_roles(
                discrepancy.discrepancy_type
            )

            priority = EscalationService.determine_priority(
                discrepancy.severity
            )

            for role in roles:

                officers = db.query(User).filter(
                    User.role == role,
                    User.is_active.is_(True),
                ).order_by(User.id.asc()).all()

                existing_escalations = db.query(Escalation).filter(
                    Escalation.invoice_id == invoice_id,
                    Escalation.discrepancy_id == discrepancy.id,
                    Escalation.assigned_role == role,
                    Escalation.status == "open",
                ).order_by(Escalation.id.asc()).all()

                # Update existing escalation records.
                if existing_escalations:

                    unassigned_escalations = [
                        escalation
                        for escalation in existing_escalations
                        if escalation.assigned_to is None
                    ]

                    if officers and unassigned_escalations:
                        officer = officers[0]
                        escalation = unassigned_escalations[0]

                        escalation.assigned_to = officer.id
                        escalation.reason = discrepancy.description
                        escalation.priority = priority

                        EscalationService.create_notification(
                            db=db,
                            officer=officer,
                            invoice_id=invoice_id,
                            description=discrepancy.description,
                        )

                        processed_escalations.append(escalation)

                    # Existing open escalation records prevent duplicates.
                    processed_escalations.extend(existing_escalations)
                    continue

                # No active officer: create an unassigned escalation.
                if not officers:

                    escalation = Escalation(
                        invoice_id=invoice_id,
                        discrepancy_id=discrepancy.id,
                        assigned_role=role,
                        assigned_to=None,
                        reason=discrepancy.description,
                        priority=priority,
                        status="open",
                    )

                    db.add(escalation)
                    db.flush()

                    processed_escalations.append(escalation)
                    continue

                # Assign a new escalation to an active officer.
                officer = officers[0]

                escalation = Escalation(
                    invoice_id=invoice_id,
                    discrepancy_id=discrepancy.id,
                    assigned_role=role,
                    assigned_to=officer.id,
                    reason=discrepancy.description,
                    priority=priority,
                    status="open",
                )

                db.add(escalation)
                db.flush()

                EscalationService.create_notification(
                    db=db,
                    officer=officer,
                    invoice_id=invoice_id,
                    description=discrepancy.description,
                )

                processed_escalations.append(escalation)

        db.flush()

        return processed_escalations


escalation_service = EscalationService()
