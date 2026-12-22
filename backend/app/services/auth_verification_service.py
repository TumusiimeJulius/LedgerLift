
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.auth_verification import AuthVerification
from app.services.email_service import email_service


class AuthVerificationService:

    CODE_EXPIRY_MINUTES = 10
    MAX_ATTEMPTS = 5
    RESEND_WAIT_SECONDS = 60

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).replace(tzinfo=None)

    @staticmethod
    def _hash_code(code: str) -> str:
        return hmac.new(
            settings.SECRET_KEY.encode("utf-8"),
            code.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()

    def send_code(
        self,
        db: Session,
        user_id: int,
        email: str,
        purpose: str,
    ) -> dict:

        allowed_purposes = {
            "registration",
            "login",
            "password_reset",
        }

        if purpose not in allowed_purposes:
            raise HTTPException(
                status_code=400,
                detail="Invalid verification purpose.",
            )

        now = self._now()

        previous = (
            db.query(AuthVerification)
            .filter(
                AuthVerification.user_id == user_id,
                AuthVerification.purpose == purpose,
                AuthVerification.is_used.is_(False),
            )
            .order_by(AuthVerification.created_at.desc())
            .first()
        )

        if previous:
            created_at = previous.created_at

            if created_at.tzinfo is not None:
                created_at = created_at.replace(tzinfo=None)

            elapsed = (now - created_at).total_seconds()

            if elapsed < self.RESEND_WAIT_SECONDS:
                remaining = int(self.RESEND_WAIT_SECONDS - elapsed)

                raise HTTPException(
                    status_code=429,
                    detail=f"Please wait {remaining} seconds before requesting another code.",
                )

            previous.is_used = True

        code = f"{secrets.randbelow(1000000):06d}"

        verification = AuthVerification(
            user_id=user_id,
            purpose=purpose,
            code_hash=self._hash_code(code),
            expires_at=now + timedelta(
                minutes=self.CODE_EXPIRY_MINUTES
            ),
            attempts=0,
            max_attempts=self.MAX_ATTEMPTS,
            is_used=False,
        )

        db.add(verification)
        db.commit()
        db.refresh(verification)

        try:
            email_service.send_verification_code(
                recipient_email=email,
                verification_code=code,
                purpose=purpose.replace("_", " ").title(),
            )

        except Exception:
            verification.is_used = True
            db.commit()

            raise HTTPException(
                status_code=502,
                detail="Unable to send verification email. Please try again.",
            )

        return {
            "success": True,
            "message": "Verification code sent successfully.",
            "expires_in_minutes": self.CODE_EXPIRY_MINUTES,
        }

    def verify_code(
        self,
        db: Session,
        user_id: int,
        purpose: str,
        code: str,
    ) -> bool:

        verification = (
            db.query(AuthVerification)
            .filter(
                AuthVerification.user_id == user_id,
                AuthVerification.purpose == purpose,
                AuthVerification.is_used.is_(False),
            )
            .order_by(AuthVerification.created_at.desc())
            .first()
        )

        if not verification:
            raise HTTPException(
                status_code=400,
                detail="No active verification code found.",
            )

        if verification.attempts >= verification.max_attempts:
            verification.is_used = True
            db.commit()

            raise HTTPException(
                status_code=429,
                detail="Maximum verification attempts exceeded. Request a new code.",
            )

        now = self._now()
        expires_at = verification.expires_at

        if expires_at.tzinfo is not None:
            expires_at = expires_at.replace(tzinfo=None)

        if now > expires_at:
            verification.is_used = True
            db.commit()

            raise HTTPException(
                status_code=400,
                detail="Verification code has expired.",
            )

        verification.attempts += 1

        supplied_hash = self._hash_code(code)

        if not hmac.compare_digest(
            verification.code_hash,
            supplied_hash,
        ):
            if verification.attempts >= verification.max_attempts:
                verification.is_used = True

            db.commit()

            raise HTTPException(
                status_code=400,
                detail="Invalid verification code.",
            )

        verification.is_used = True
        db.commit()

        return True


auth_verification_service = AuthVerificationService()
