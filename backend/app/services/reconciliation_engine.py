
from decimal import Decimal, InvalidOperation


class ReconciliationEngine:

    @staticmethod
    def propose_resolution(
        invoice: dict,
        purchase_order: dict,
        discrepancies: list,
        policy_result: dict,
        decision_result: dict
    ) -> dict:

        if not invoice or not purchase_order:
            return {
                "resolution_status": "blocked",
                "resolution_type": None,
                "adjusted_amount": None,
                "recommendations": [],
                "explanation": "Invoice or purchase order information is missing."
            }

        if policy_result.get("requires_approval", False):
            return {
                "resolution_status": "approval_required",
                "resolution_type": None,
                "adjusted_amount": None,
                "recommendations": [
                    "Submit the invoice for human approval."
                ],
                "explanation": "Financial policy requires human approval."
            }

        if not decision_result.get("automatic_resolution_allowed", False):
            return {
                "resolution_status": "manual_review_required",
                "resolution_type": None,
                "adjusted_amount": None,
                "recommendations": [
                    "Review the decision and resolve the identified issues manually."
                ],
                "explanation": decision_result.get("reason")
            }

        original_amount = Decimal(str(invoice.get("total_amount", 0)))
        expected_amount = Decimal(str(purchase_order.get("total_amount", 0)))

        if original_amount == expected_amount and not discrepancies:
            return {
                "resolution_status": "matched",
                "resolution_type": "no_adjustment_required",
                "original_amount": float(original_amount),
                "adjusted_amount": float(original_amount),
                "recommendations": [
                    "No correction is necessary.",
                    "Proceed with the approved invoice."
                ],
                "explanation": (
                    "Invoice matches the purchase order. "
                    "No adjustment is required."
                )
            }

        recommendations = []

        for discrepancy in discrepancies:
            discrepancy_type = str(
                discrepancy.get("type", "")
            ).lower()

            if discrepancy_type in {
                "unit_price_mismatch",
                "price_mismatch",
                "amount_mismatch"
            }:
                recommendations.append(
                    "Compare invoice prices with purchase order prices "
                    "and correct any confirmed pricing errors."
                )

            elif discrepancy_type in {
                "quantity_mismatch",
                "quantity_difference"
            }:
                recommendations.append(
                    "Verify ordered, received and invoiced quantities "
                    "before correcting the invoice."
                )

            elif discrepancy_type in {
                "supplier_mismatch",
                "supplier_verification_failed"
            }:
                recommendations.append(
                    "Verify the supplier identity and confirm that "
                    "the invoice belongs to the approved supplier."
                )

            elif discrepancy_type in {
                "purchase_order_mismatch",
                "po_mismatch"
            }:
                recommendations.append(
                    "Verify the purchase order reference and match "
                    "the invoice against the correct purchase order."
                )

            elif discrepancy_type in {
                "goods_receipt_mismatch",
                "receipt_mismatch"
            }:
                recommendations.append(
                    "Check the goods receipt and confirm the quantities "
                    "and items actually received."
                )

            elif discrepancy_type in {
                "duplicate_invoice",
                "possible_duplicate"
            }:
                recommendations.append(
                    "Compare the invoice with existing records and "
                    "confirm whether it is a duplicate."
                )

            elif discrepancy_type in {
                "tax_mismatch",
                "tax_error"
            }:
                recommendations.append(
                    "Recalculate the applicable taxes and verify "
                    "the invoice tax details."
                )

            else:
                recommendations.append(
                    "Investigate the discrepancy and obtain supporting "
                    "documentation before making corrections."
                )

        recommendations = list(dict.fromkeys(recommendations))

        if not recommendations:
            recommendations.append(
                "Review the invoice and purchase order before "
                "proposing any financial adjustment."
            )

        return {
            "resolution_status": "proposed",
            "resolution_type": "recommended_correction",
            "original_amount": float(original_amount),
            "adjusted_amount": float(original_amount),
            "recommendations": recommendations,
            "explanation": (
                "Specific resolution recommendations have been generated. "
                "No financial adjustment has been made automatically."
            )
        }


reconciliation_engine = ReconciliationEngine()
