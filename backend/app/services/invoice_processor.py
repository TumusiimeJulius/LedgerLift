
from app.services.invoice_extraction import invoice_extraction_service
from app.services.three_way_matching import three_way_matching_service
from app.services.discrepancy_detection import discrepancy_detection_service
from app.services.policy_engine import policy_engine
from app.services.decision_engine import decision_engine
from app.services.reconciliation_engine import reconciliation_engine


class InvoiceProcessor:

    def process_invoice(
        self,
        invoice: dict,
        purchase_order: dict,
        goods_receipt: dict,
        policies: list
    ) -> dict:

        matching_result = three_way_matching_service.match_invoice(
            invoice,
            purchase_order,
            goods_receipt
        )

        discrepancy_result = discrepancy_detection_service.detect_discrepancies(
            invoice,
            purchase_order,
            goods_receipt
        )

        policy_result = policy_engine.evaluate_invoice(
            invoice,
            purchase_order,
            policies
        )

        decision_result = decision_engine.make_decision(
            matching_result,
            discrepancy_result,
            policy_result,
            invoice
        )

        resolution_result = reconciliation_engine.propose_resolution(
            invoice,
            purchase_order,
            discrepancy_result,
            policy_result,
            decision_result
        )

        return {
            "invoice_id": invoice.get("id"),
            "processing_status": "completed",
            "matching_result": matching_result,
            "discrepancy_result": discrepancy_result,
            "policy_result": policy_result,
            "decision_result": decision_result,
            "resolution_result": resolution_result
        }


invoice_processor = InvoiceProcessor()
