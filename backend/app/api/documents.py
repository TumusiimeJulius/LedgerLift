
import os
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models.document import Document
from app.models.invoice import Invoice
from app.models.user import User
from app.schemas.document import DocumentResponse
from app.services.document_processing import document_processing_service

router = APIRouter()

UPLOAD_DIRECTORY = "uploads"
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".docx", ".xlsx"}
MAX_FILE_SIZE = 20 * 1024 * 1024


def validate_invoice(db: Session, invoice_id: int | None):
    if invoice_id is None:
        return None

    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()

    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    return invoice


@router.post("/upload", response_model=DocumentResponse, status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    invoice_id: int | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    original_filename = os.path.basename(file.filename or "document")
    extension = os.path.splitext(original_filename)[1].lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Unsupported document format")

    invoice = validate_invoice(db, invoice_id)

    content = await file.read()

    if not content:
        raise HTTPException(status_code=400, detail="Uploaded document is empty")

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File exceeds 20 MB limit")

    os.makedirs(UPLOAD_DIRECTORY, exist_ok=True)

    stored_filename = f"{uuid.uuid4().hex}{extension}"
    storage_path = os.path.join(UPLOAD_DIRECTORY, stored_filename)

    try:
        with open(storage_path, "wb") as uploaded_file:
            uploaded_file.write(content)

        document = Document(
            filename=stored_filename,
            original_filename=original_filename,
            document_type=extension.lstrip("."),
            storage_path=storage_path,
            mime_type=file.content_type,
            file_size=len(content),
            uploaded_by=current_user.id,
            invoice_id=invoice_id,
            processing_status="Processing",
        )

        db.add(document)

        if invoice:
            invoice.document_path = storage_path

        db.commit()
        db.refresh(document)

        processing_result = document_processing_service.process_document(
            storage_path
        )

        document.extracted_data = processing_result
        document.processing_status = processing_result.get(
            "processing_status", "failed"
        )
        document.processing_error = processing_result.get("error")

        db.commit()
        db.refresh(document)

        return document

    except Exception as error:
        db.rollback()

        if os.path.exists(storage_path):
            os.remove(storage_path)

        raise HTTPException(
            status_code=500,
            detail=f"Document processing failed: {str(error)}",
        )

    finally:
        await file.close()


@router.get("/", response_model=list[DocumentResponse])
def list_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(Document).all()


@router.get("/{document_id}", response_model=DocumentResponse)
def get_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    document = db.query(Document).filter(
        Document.id == document_id
    ).first()

    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    return document


@router.put("/{document_id}", response_model=DocumentResponse)
async def update_document(
    document_id: int,
    file: UploadFile | None = File(None),
    invoice_id: int | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    document = db.query(Document).filter(
        Document.id == document_id
    ).first()

    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    old_storage_path = document.storage_path
    new_storage_path = None
    old_invoice_id = document.invoice_id

    try:
        if invoice_id is not None:
            invoice = validate_invoice(db, invoice_id)

            if old_invoice_id and old_invoice_id != invoice_id:
                old_invoice = db.query(Invoice).filter(
                    Invoice.id == old_invoice_id
                ).first()

                if old_invoice and old_invoice.document_path == old_storage_path:
                    old_invoice.document_path = None

            document.invoice_id = invoice_id

            if invoice:
                invoice.document_path = old_storage_path

        if file is not None:
            original_filename = os.path.basename(file.filename or "document")
            extension = os.path.splitext(original_filename)[1].lower()

            if extension not in ALLOWED_EXTENSIONS:
                raise HTTPException(
                    status_code=400,
                    detail="Unsupported document format",
                )

            content = await file.read()

            if not content:
                raise HTTPException(
                    status_code=400,
                    detail="Uploaded document is empty",
                )

            if len(content) > MAX_FILE_SIZE:
                raise HTTPException(
                    status_code=413,
                    detail="File exceeds 20 MB limit",
                )

            os.makedirs(UPLOAD_DIRECTORY, exist_ok=True)

            stored_filename = f"{uuid.uuid4().hex}{extension}"
            new_storage_path = os.path.join(
                UPLOAD_DIRECTORY, stored_filename
            )

            with open(new_storage_path, "wb") as uploaded_file:
                uploaded_file.write(content)

            document.filename = stored_filename
            document.original_filename = original_filename
            document.document_type = extension.lstrip(".")
            document.storage_path = new_storage_path
            document.mime_type = file.content_type
            document.file_size = len(content)
            document.processing_status = "Processing"
            document.processing_error = None
            document.extracted_data = None

            linked_invoice = db.query(Invoice).filter(
                Invoice.id == document.invoice_id
            ).first()

            if linked_invoice:
                linked_invoice.document_path = new_storage_path

        db.commit()
        db.refresh(document)

        if file is not None:
            processing_result = document_processing_service.process_document(
                document.storage_path
            )

            document.extracted_data = processing_result
            document.processing_status = processing_result.get(
                "processing_status", "failed"
            )
            document.processing_error = processing_result.get("error")

            db.commit()
            db.refresh(document)

            if old_storage_path != document.storage_path:
                if os.path.exists(old_storage_path):
                    os.remove(old_storage_path)

        return document

    except HTTPException:
        db.rollback()

        if new_storage_path and os.path.exists(new_storage_path):
            os.remove(new_storage_path)

        raise

    except Exception as error:
        db.rollback()

        if new_storage_path and os.path.exists(new_storage_path):
            os.remove(new_storage_path)

        raise HTTPException(
            status_code=500,
            detail=f"Document update failed: {str(error)}",
        )

    finally:
        if file is not None:
            await file.close()


@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    document = db.query(Document).filter(
        Document.id == document_id
    ).first()

    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    storage_path = document.storage_path

    if document.invoice_id:
        invoice = db.query(Invoice).filter(
            Invoice.id == document.invoice_id
        ).first()

        if invoice and invoice.document_path == storage_path:
            invoice.document_path = None

    try:
        db.delete(document)
        db.commit()

        if storage_path and os.path.exists(storage_path):
            os.remove(storage_path)

        return {"message": "Document deleted successfully"}

    except Exception as error:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Document deletion failed: {str(error)}",
        )
