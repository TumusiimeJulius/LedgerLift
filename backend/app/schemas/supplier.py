from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr


class SupplierCreate(BaseModel):
    supplier_name: str
    supplier_code: str
    email: EmailStr | None = None
    phone_number: str | None = None
    address: str | None = None
    tax_identification_number: str | None = None


class SupplierResponse(BaseModel):
    id: int
    supplier_name: str
    supplier_code: str
    email: str | None = None
    phone_number: str | None = None
    address: str | None = None
    tax_identification_number: str | None = None
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)