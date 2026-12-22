from pathlib import Path

from app.services.invoice_extraction import invoice_extraction_service
from app.services.ai_invoice_understanding import (
    ai_invoice_understanding_service
)
from app.services.ai_fraud_detection import (
    ai_fraud_detection_service
)


class DocumentProcessingService:

    @staticmethod
    def process_document(file_path: str) -> dict:

        path = Path(file_path)

        if not path.exists():
            return {
                "processing_status": "failed",
                "error": "Document file does not exist."
            }

        try:
            extracted_text = invoice_extraction_service.extract_text(
                str(path)
            )

            extracted_data = invoice_extraction_service.extract_invoice_data(
                extracted_text
            )

            try:
                ai_result = (
                    ai_invoice_understanding_service.understand_invoice(
                        extracted_text
                    )
                )

            except Exception as ai_error:
                ai_result = {
                    "ai_extraction_status": "failed",
                    "error": str(ai_error)
                }

            fraud_invoice_data = {
                **extracted_data,
                **ai_result.get("extracted_data", {})
            }

            try:
                fraud_result = (
                    ai_fraud_detection_service.analyse_invoice(
                        fraud_invoice_data
                    )
                )

            except Exception as fraud_error:
                fraud_result = {
                    "ai_fraud_analysis_status": "failed",
                    "error": str(fraud_error),
                    "automated_action_taken": False
                }

            return {
                "filename": path.name,
                "processing_status": extracted_data.get(
                    "extraction_status", "completed"
                ),
                "extracted_data": extracted_data,
                "ai_understanding": ai_result,
                "ai_fraud_analysis": fraud_result
            }

        except Exception as error:
            return {
                "filename": path.name,
                "processing_status": "failed",
                "error": str(error)
            }


document_processing_service = DocumentProcessingService()