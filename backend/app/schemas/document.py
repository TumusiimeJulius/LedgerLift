from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class DocumentResponse(BaseModel):
    id: int
    filename: str
    original_filename: str
    document_type: str
    storage_path: str
    mime_type: str
    file_size: int
    uploaded_by: int | None
    invoice_id: int | None
    extracted_data: dict[str, Any] | None
    processing_status: str
    processing_error: str | None
    uploaded_at: datetime

    model_config = ConfigDict(from_attributes=True)