
import os
import html

import sib_api_v3_sdk
from dotenv import load_dotenv
from sib_api_v3_sdk.rest import ApiException


load_dotenv()


class EmailService:

    def __init__(self):
        self.api_key = os.getenv("BREVO_API_KEY")
        self.sender_email = os.getenv("BREVO_SENDER_EMAIL")
        self.sender_name = os.getenv("BREVO_SENDER_NAME", "LedgerLift")

    def send_email(
        self,
        recipient_email: str,
        subject: str,
        html_content: str,
        text_content: str | None = None
    ) -> dict:

        if not self.api_key:
            raise RuntimeError("BREVO_API_KEY is not configured.")

        if not self.sender_email:
            raise RuntimeError("BREVO_SENDER_EMAIL is not configured.")

        configuration = sib_api_v3_sdk.Configuration()
        configuration.api_key["api-key"] = self.api_key

        api_client = sib_api_v3_sdk.ApiClient(configuration)

        email_api = sib_api_v3_sdk.TransactionalEmailsApi(api_client)

        email = sib_api_v3_sdk.SendSmtpEmail(
            to=[{"email": recipient_email}],
            sender={
                "name": self.sender_name,
                "email": self.sender_email
            },
            subject=subject,
            html_content=html_content,
            text_content=text_content
        )

        try:
            response = email_api.send_transac_email(email)

            return {
                "success": True,
                "message": "Email sent successfully.",
                "message_id": getattr(response, "message_id", None)
            }

        except ApiException as error:
            raise RuntimeError(
                f"Brevo email delivery failed: {error.reason}"
            ) from error

    def send_verification_code(
        self,
        recipient_email: str,
        verification_code: str,
        purpose: str = "Email verification"
    ) -> dict:

        safe_code = html.escape(verification_code)
        safe_purpose = html.escape(purpose)

        html_content = f"""
        <html>
            <body>
                <h2>LedgerLift Security Verification</h2>
                <p>Your verification code is:</p>
                <h1>{safe_code}</h1>
                <p>This code is for: {safe_purpose}.</p>
                <p>Do not share this code with anyone.</p>
                <p>If you did not request this code, ignore this email.</p>
            </body>
        </html>
        """

        text_content = (
            f"Your LedgerLift verification code is {verification_code}. "
            f"Purpose: {purpose}. Do not share this code."
        )

        return self.send_email(
            recipient_email=recipient_email,
            subject=f"LedgerLift - {purpose}",
            html_content=html_content,
            text_content=text_content
        )


email_service = EmailService()
