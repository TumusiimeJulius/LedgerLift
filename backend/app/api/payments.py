
from datetime import datetime, timezone
from uuid import uuid4
from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.payment import Payment
from app.models.invoice import Invoice
from app.schemas.payment import (
    PaymentCreate,
    PaymentStatusUpdate,
    PaymentResponse,
)
from app.services.payment_service import PaymentService
from app.services.transaction_monitor import transaction_monitor

router = APIRouter(prefix="/payments", tags=["Payments"])


class IncomingTransactionCreate(BaseModel):
    invoice_id: int
    amount: Decimal = Field(gt=0)
    currency: str = Field(min_length=3, max_length=10)
    payment_method: str = Field(min_length=2, max_length=50)
    transaction_reference: str = Field(min_length=2, max_length=150)


class PaymentUpdate(BaseModel):
    amount: Decimal = Field(gt=0)
    currency: str = Field(min_length=3, max_length=10)
    payment_method: str = Field(min_length=2, max_length=50)


class SandboxPaymentRequest(BaseModel):
    outcome: str = Field(pattern="^(success|failure)$")


@router.post("/initiate", response_model=PaymentResponse, status_code=201)
def initiate_payment(
    payment_data: PaymentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        return PaymentService.initiate_payment(
            db=db,
            invoice_id=payment_data.invoice_id,
            amount=payment_data.amount,
            currency=payment_data.currency,
            payment_method=payment_data.payment_method,
            user_id=current_user.id,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.post(
    "/{payment_id}/sandbox-simulate",
    response_model=PaymentResponse,
)
def simulate_sandbox_payment(
    payment_id: int,
    simulation_data: SandboxPaymentRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        return PaymentService.simulate_sandbox_payment(
            db=db,
            payment_id=payment_id,
            outcome=simulation_data.outcome,
        )
    except ValueError as error:
        message = str(error)
        status_code = 404 if message == "Payment not found." else 400
        raise HTTPException(status_code=status_code, detail=message)


@router.post(
    "/incoming-transaction",
    response_model=PaymentResponse,
    status_code=201,
)
def record_incoming_transaction(
    transaction_data: IncomingTransactionCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        invoice = (
            db.query(Invoice)
            .filter(Invoice.id == transaction_data.invoice_id)
            .with_for_update()
            .first()
        )

        if not invoice:
            raise HTTPException(
                status_code=404,
                detail="Associated invoice not found.",
            )

        if transaction_data.currency.upper() != invoice.currency.upper():
            raise HTTPException(
                status_code=400,
                detail="Transaction currency does not match invoice currency.",
            )

        amount = Decimal(str(transaction_data.amount)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

        summary = PaymentService.calculate_payment_summary(db, invoice)

        if summary["outstanding_amount"] <= 0:
            raise HTTPException(
                status_code=400,
                detail="Invoice has already been fully paid.",
            )

        if amount > summary["outstanding_amount"]:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Transaction exceeds outstanding balance of "
                    f"{summary['outstanding_amount']}."
                ),
            )

        payment = Payment(
            invoice_id=transaction_data.invoice_id,
            payment_reference=f"EXT-{uuid4().hex[:12].upper()}",
            amount=amount,
            currency=transaction_data.currency.upper(),
            payment_method=transaction_data.payment_method,
            payment_status="Completed",
            transaction_reference=transaction_data.transaction_reference.strip(),
            initiated_by=current_user.id,
            processed_at=datetime.now(timezone.utc),
        )

        db.add(payment)
        db.flush()

        transaction_monitor.monitor_transaction(
            db=db,
            payment=payment,
        )

        PaymentService.update_invoice_payment_status(db, invoice)

        db.commit()
        db.refresh(payment)

        return payment

    except HTTPException:
        db.rollback()
        raise
    except ValueError as error:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to record and monitor incoming transaction.",
        )


@router.put("/{payment_id}", response_model=PaymentResponse)
def update_payment(
    payment_id: int,
    payment_data: PaymentUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        payment = (
            db.query(Payment)
            .filter(Payment.id == payment_id)
            .with_for_update()
            .first()
        )

        if not payment:
            raise HTTPException(
                status_code=404,
                detail="Payment not found.",
            )

        if payment.payment_status != "Pending":
            raise HTTPException(
                status_code=400,
                detail="Only pending payments can be edited.",
            )

        invoice = (
            db.query(Invoice)
            .filter(Invoice.id == payment.invoice_id)
            .with_for_update()
            .first()
        )

        if not invoice:
            raise HTTPException(
                status_code=404,
                detail="Associated invoice not found.",
            )

        if payment_data.currency.upper() != invoice.currency.upper():
            raise HTTPException(
                status_code=400,
                detail="Payment currency must match invoice currency.",
            )

        amount = Decimal(str(payment_data.amount)).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )

        summary = PaymentService.calculate_payment_summary(db, invoice)

        if amount > summary["outstanding_amount"] + payment.amount:
            raise HTTPException(
                status_code=400,
                detail="Payment amount exceeds the invoice outstanding balance.",
            )

        payment.amount = amount
        payment.currency = payment_data.currency.upper()
        payment.payment_method = payment_data.payment_method.strip()

        db.commit()
        db.refresh(payment)

        return payment

    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to update payment.",
        )


@router.delete("/{payment_id}")
def delete_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        payment = (
            db.query(Payment)
            .filter(Payment.id == payment_id)
            .with_for_update()
            .first()
        )

        if not payment:
            raise HTTPException(
                status_code=404,
                detail="Payment not found.",
            )

        if payment.payment_status not in ["Pending", "Failed"]:
            raise HTTPException(
                status_code=400,
                detail="Completed payments cannot be deleted.",
            )

        invoice = (
            db.query(Invoice)
            .filter(Invoice.id == payment.invoice_id)
            .with_for_update()
            .first()
        )

        if not invoice:
            raise HTTPException(
                status_code=404,
                detail="Associated invoice not found.",
            )

        db.delete(payment)
        db.flush()

        PaymentService.update_invoice_payment_status(db, invoice)

        db.commit()

        return {
            "message": "Payment deleted successfully.",
            "payment_id": payment_id,
        }

    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to delete payment.",
        )


@router.patch("/{payment_id}/status", response_model=PaymentResponse)
def update_payment_status(
    payment_id: int,
    status_data: PaymentStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        return PaymentService.update_payment_status(
            db=db,
            payment_id=payment_id,
            payment_status=status_data.payment_status,
            transaction_reference=status_data.transaction_reference,
            failure_reason=status_data.failure_reason,
        )
    except ValueError as error:
        message = str(error)
        status_code = 404 if message == "Payment not found." else 400
        raise HTTPException(status_code=status_code, detail=message)


@router.get("/invoice/{invoice_id}/summary")
def get_invoice_payment_summary(
    invoice_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    invoice = db.query(Invoice).filter(
        Invoice.id == invoice_id
    ).first()

    if not invoice:
        raise HTTPException(
            status_code=404,
            detail="Invoice not found.",
        )

    summary = PaymentService.calculate_payment_summary(db, invoice)

    return {
        "invoice_id": invoice.id,
        "invoice_number": invoice.invoice_number,
        "currency": invoice.currency,
        "invoice_total": float(summary["invoice_total"]),
        "total_paid": float(summary["total_paid"]),
        "outstanding_amount": float(summary["outstanding_amount"]),
        "percentage_paid": float(summary["percentage_paid"]),
        "payment_status": summary["payment_status"],
    }


@router.get("/", response_model=list[PaymentResponse])
def get_payments(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return (
        db.query(Payment)
        .order_by(Payment.id.desc())
        .all()
    )


@router.get("/{payment_id}", response_model=PaymentResponse)
def get_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    payment = db.query(Payment).filter(
        Payment.id == payment_id
    ).first()

    if not payment:
        raise HTTPException(
            status_code=404,
            detail="Payment not found.",
        )

    return payment
