
import os
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy.orm import Session

from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

from app.database.connection import get_db
from app.models.user import User
from app.schemas.auth import (
    UserRegister,
    VerifyEmailRequest,
    ResendVerificationRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    Token,
)
from app.core.security import (
    get_password_hash,
    verify_password,
    create_access_token,
)
from app.services.auth_verification_service import auth_verification_service

router = APIRouter()


class GoogleLoginRequest(BaseModel):
    credential: str


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_user(data: UserRegister, db: Session = Depends(get_db)):
    existing_user = db.query(User).filter(User.email == data.email).first()

    if existing_user:
        raise HTTPException(status_code=409, detail="Email is already registered.")

    existing_phone = db.query(User).filter(
        User.phone_number == data.phone_number
    ).first()

    if existing_phone:
        raise HTTPException(status_code=409, detail="Phone number is already registered.")

    user = User(
        full_name=data.full_name,
        email=data.email,
        phone_number=data.phone_number,
        hashed_password=get_password_hash(data.password),
        role="finance_user",
        is_active=False,
        is_email_verified=False,
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    auth_verification_service.send_code(
        db=db,
        user_id=user.id,
        email=user.email,
        purpose="registration",
    )

    return {
        "success": True,
        "message": "Registration received. Check your email for the verification code.",
        "email": user.email,
        "verification_required": True,
    }


@router.post("/google", response_model=Token)
def google_login(
    data: GoogleLoginRequest,
    db: Session = Depends(get_db),
):
    client_id = os.getenv("GOOGLE_CLIENT_ID")

    if not client_id:
        raise HTTPException(
            status_code=500,
            detail="Google authentication is not configured.",
        )

    try:
        google_user = id_token.verify_oauth2_token(
            data.credential,
            google_requests.Request(),
            client_id,
        )
    except ValueError:
        raise HTTPException(
            status_code=401,
            detail="Invalid Google authentication token.",
        )
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Unable to verify Google authentication.",
        )

    email = google_user.get("email")
    email_verified = google_user.get("email_verified", False)
    full_name = google_user.get("name") or "Google User"

    if not email or not email_verified:
        raise HTTPException(
            status_code=403,
            detail="A verified Google email address is required.",
        )

    user = db.query(User).filter(User.email == email).first()

    if user:
        user.is_email_verified = True
        user.is_active = True
        db.commit()
        db.refresh(user)

    else:
        user = User(
            full_name=full_name[:150],
            email=email,
            phone_number=None,
            hashed_password=get_password_hash(secrets.token_urlsafe(48)),
            role="finance_user",
            is_active=True,
            is_email_verified=True,
        )

        db.add(user)
        db.commit()
        db.refresh(user)

    access_token = create_access_token(data={"sub": user.email})

    return {
        "access_token": access_token,
        "token_type": "bearer",
    }


@router.post("/verify-email")
def verify_email(data: VerifyEmailRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email).first()

    if not user:
        raise HTTPException(status_code=404, detail="Account not found.")

    if user.is_email_verified:
        raise HTTPException(status_code=400, detail="Email is already verified.")

    auth_verification_service.verify_code(
        db=db,
        user_id=user.id,
        purpose="registration",
        code=data.code,
    )

    user.is_email_verified = True
    user.is_active = True
    db.commit()

    return {
        "success": True,
        "message": "Email verified successfully. Your account is now active.",
    }


@router.post("/resend-verification")
def resend_verification(
    data: ResendVerificationRequest,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == data.email).first()

    if not user or user.is_email_verified or user.is_active:
        return {
            "success": True,
            "message": "If the account requires verification, a new code will be sent.",
        }

    auth_verification_service.send_code(
        db=db,
        user_id=user.id,
        email=user.email,
        purpose="registration",
    )

    return {
        "success": True,
        "message": "A new verification code has been sent to your email.",
    }


@router.post("/forgot-password")
def forgot_password(
    data: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == data.email).first()

    if not user or not user.is_active or not user.is_email_verified:
        return {
            "success": True,
            "message": "If the account exists, password reset instructions will be sent.",
        }

    auth_verification_service.send_code(
        db=db,
        user_id=user.id,
        email=user.email,
        purpose="password_reset",
    )

    return {
        "success": True,
        "message": "If the account exists, password reset instructions will be sent.",
    }


@router.post("/reset-password")
def reset_password(
    data: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == data.email).first()

    if not user or not user.is_active or not user.is_email_verified:
        raise HTTPException(
            status_code=400,
            detail="Invalid password reset request.",
        )

    auth_verification_service.verify_code(
        db=db,
        user_id=user.id,
        purpose="password_reset",
        code=data.code,
    )

    user.hashed_password = get_password_hash(data.new_password)
    db.commit()

    return {
        "success": True,
        "message": "Password reset successfully. You can now log in with your new password.",
    }


@router.post("/login", response_model=Token)
def login_user(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(
        User.email == form_data.username
    ).first()

    if not user or not verify_password(
        form_data.password,
        user.hashed_password,
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email before logging in.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive.",
        )

    access_token = create_access_token(data={"sub": user.email})

    return {
        "access_token": access_token,
        "token_type": "bearer",
    }
