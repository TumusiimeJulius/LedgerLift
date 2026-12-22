from sqlalchemy.orm import Session

from app.models.supplier import Supplier
from app.integrations.brevo_email import brevo_email


class SupplierCommunicationService:

    @staticmethod
    def send_supplier_email(
        db: Session,
        supplier_id: int,
        subject: str,
        html_content: str,
        text_content: str | None = None
    ) -> dict:

        supplier = db.query(Supplier).filter(
            Supplier.id == supplier_id
        ).first()

        if not supplier:
            raise ValueError("Supplier not found.")

        if not supplier.is_active:
            raise ValueError("Supplier account is inactive.")

        if not supplier.email:
            raise ValueError("Supplier email address is missing.")

        result = brevo_email.send_email(
            recipient_email=supplier.email,
            subject=subject,
            html_content=html_content,
            text_content=text_content
        )

        return {
            "success": True,
            "supplier_id": supplier.id,
            "supplier_name": supplier.supplier_name,
            "recipient": supplier.email,
            "message_id": result.get("messageId")
        }


supplier_communication_service = SupplierCommunicationService()