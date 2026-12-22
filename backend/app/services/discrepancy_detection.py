
from decimal import Decimal


class DiscrepancyDetectionService:

    @staticmethod
    def detect_discrepancies(
        invoice: dict,
        purchase_order: dict,
        goods_receipt: dict,
        variance_threshold: float = 0.05
    ) -> list:

        discrepancies = []

        invoice_amount = Decimal(str(invoice.get("total_amount", 0)))
        po_amount = Decimal(str(purchase_order.get("total_amount", 0)))

        if po_amount > 0:
            variance = abs(invoice_amount - po_amount) / po_amount

            if variance > Decimal(str(variance_threshold)):
                discrepancies.append({
                    "type": "price_variance",
                    "severity": "high" if variance > Decimal("0.10") else "medium",
                    "expected_value": float(po_amount),
                    "actual_value": float(invoice_amount),
                    "difference_amount": float(invoice_amount - po_amount),
                    "description": "Invoice price variance exceeds the permitted threshold."
                })

        if invoice.get("supplier_id") != purchase_order.get("supplier_id"):
            discrepancies.append({
                "type": "supplier_mismatch",
                "severity": "high",
                "description": "Invoice supplier does not match purchase order supplier."
            })

        if invoice.get("purchase_order_id") != purchase_order.get("id"):
            discrepancies.append({
                "type": "purchase_order_mismatch",
                "severity": "high",
                "description": "Invoice references an incorrect purchase order."
            })

        if goods_receipt.get("purchase_order_id") != purchase_order.get("id"):
            discrepancies.append({
                "type": "goods_receipt_mismatch",
                "severity": "high",
                "description": "Goods receipt does not reference the expected purchase order."
            })

        invoice_items = invoice.get("items", [])
        receipt_items = goods_receipt.get("items", [])

        received_quantities = {
            item.get("product_code"): Decimal(
                str(item.get("accepted_quantity", 0))
            )
            for item in receipt_items
        }

        for item in invoice_items:
            product_code = item.get("product_code")
            invoiced_quantity = Decimal(str(item.get("quantity", 0)))
            received_quantity = received_quantities.get(
                product_code, Decimal("0")
            )

            if invoiced_quantity > received_quantity:
                discrepancies.append({
                    "type": "quantity_variance",
                    "severity": "high",
                    "product_code": product_code,
                    "expected_value": float(received_quantity),
                    "actual_value": float(invoiced_quantity),
                    "difference_amount": float(
                        invoiced_quantity - received_quantity
                    ),
                    "description": (
                        f"Invoiced quantity exceeds accepted received "
                        f"quantity for {product_code}."
                    )
                })

        return discrepancies


discrepancy_detection_service = DiscrepancyDetectionService()
