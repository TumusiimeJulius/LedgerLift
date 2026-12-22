from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.financial_policy import FinancialPolicy
from app.models.user import User
from app.schemas.financial_policy import (
    FinancialPolicyCreate,
    FinancialPolicyResponse,
)

router = APIRouter()


@router.post("/", response_model=FinancialPolicyResponse, status_code=201)
def create_financial_policy(
    data: FinancialPolicyCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    policy = FinancialPolicy(**data.model_dump())

    db.add(policy)
    db.commit()
    db.refresh(policy)

    return policy


@router.get("/", response_model=list[FinancialPolicyResponse])
def list_financial_policies(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(FinancialPolicy).all()


@router.get("/{policy_id}", response_model=FinancialPolicyResponse)
def get_financial_policy(
    policy_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    policy = db.query(FinancialPolicy).filter(
        FinancialPolicy.id == policy_id
    ).first()

    if not policy:
        raise HTTPException(
            status_code=404,
            detail="Financial policy not found",
        )

    return policy