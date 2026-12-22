
import httpx

from app.core.config import settings


class BrevoEmail:

    API_URL = "https://api.brevo.com/v3/smtp/email"

    @staticmethod
    def send_email(
        recipient_email: str,
        subject: str,
        html_content: str,
        text_content: str | None = None
    ) -> dict:

        if not settings.BREVO_API_KEY:
            raise ValueError("Brevo API key is not configured.")

        if not settings.BREVO_SENDER_EMAIL:
            raise ValueError("Brevo sender email is not configured.")

        headers = {
            "accept": "application/json",
            "api-key": settings.BREVO_API_KEY,
            "content-type": "application/json"
        }

        payload = {
            "sender": {
                "name": settings.BREVO_SENDER_NAME,
                "email": settings.BREVO_SENDER_EMAIL
            },
            "to": [
                {
                    "email": recipient_email
                }
            ],
            "subject": subject,
            "htmlContent": html_content
        }

        if text_content:
            payload["textContent"] = text_content

        response = httpx.post(
            BrevoEmail.API_URL,
            headers=headers,
            json=payload,
            timeout=30.0
        )

        # Display Brevo's response to identify the cause of errors.
        print(
            "Brevo response:",
            response.status_code,
            response.text
        )

        response.raise_for_status()

        return response.json()


brevo_email = BrevoEmail()
