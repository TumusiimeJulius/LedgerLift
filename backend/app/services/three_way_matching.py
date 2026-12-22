
from decimal import Decimal


class ThreeWayMatchingService:

    @staticmethod
    def match_invoice(
        invoice: dict,
        purchase_order: dict,
        goods_receipt: dict
    ) -> dict:

        discrepancies = []

        invoice_amount = Decimal(str(invoice.get("total_amount", 0)))
        po_amount = Decimal(str(purchase_order.get("total_amount", 0)))

        if invoice_amount != po_amount:
            discrepancies.append({
                "type": "price_mismatch",
                "severity": "medium",
                "expected_value": float(po_amount),
                "actual_value": float(invoice_amount),
                "difference_amount": float(invoice_amount - po_amount),
                "description": "Invoice total does not match purchase order total."
            })

        invoice_supplier = invoice.get("supplier_id")
        po_supplier = purchase_order.get("supplier_id")
        receipt_supplier = goods_receipt.get("supplier_id")

        if len({invoice_supplier, po_supplier, receipt_supplier}) > 1:
            discrepancies.append({
                "type": "supplier_mismatch",
                "severity": "high",
                "description": "Supplier information does not match across records."
            })

        invoice_po_id = invoice.get("purchase_order_id")
        receipt_po_id = goods_receipt.get("purchase_order_id")
        po_id = purchase_order.get("id")

        if invoice_po_id != po_id or receipt_po_id != po_id:
            discrepancies.append({
                "type": "purchase_order_mismatch",
                "severity": "high",
                "description": "Invoice or goods receipt references a different purchase order."
            })

        invoice_items = invoice.get("items", [])
        po_items = purchase_order.get("items", [])
        receipt_items = goods_receipt.get("items", [])

        if not invoice_items:
            discrepancies.append({
                "type": "missing_invoice_items",
                "severity": "high",
                "description": "Invoice contains no item details."
            })

        if not po_items:
            discrepancies.append({
                "type": "missing_purchase_order_items",
                "severity": "high",
                "description": "Purchase order contains no item details."
            })

        if not receipt_items:
            discrepancies.append({
                "type": "missing_goods_receipt_items",
                "severity": "high",
                "description": "Goods receipt contains no item details."
            })

        po_items_by_code = {
            item.get("product_code"): item
            for item in po_items
        }

        po_quantities = {
            item.get("product_code"): Decimal(str(item.get("quantity", 0)))
            for item in po_items
        }

        invoice_quantities = {
            item.get("product_code"): Decimal(str(item.get("quantity", 0)))
            for item in invoice_items
        }

        received_quantities = {
            item.get("product_code"): Decimal(str(item.get("accepted_quantity", 0)))
            for item in receipt_items
        }

        # Compare individual invoice and purchase order unit prices.
        for invoice_item in invoice_items:
            product_code = invoice_item.get("product_code")
            po_item = po_items_by_code.get(product_code)

            if po_item is None:
                discrepancies.append({
                    "type": "unmatched_invoice_item",
                    "severity": "high",
                    "product_code": product_code,
                    "description": f"Invoice item {product_code} is not present in the purchase order."
                })
                continue

            invoice_price = Decimal(str(invoice_item.get("unit_price", 0)))
            po_price = Decimal(str(po_item.get("unit_price", 0)))

            if invoice_price != po_price:
                discrepancies.append({
                    "type": "unit_price_mismatch",
                    "severity": "medium",
                    "product_code": product_code,
                    "expected_value": float(po_price),
                    "actual_value": float(invoice_price),
                    "difference_amount": float(
                        (invoice_price - po_price)
                        * Decimal(str(invoice_item.get("quantity", 0)))
                    ),
                    "description": (
                        f"Invoice unit price for {product_code} "
                        f"does not match the purchase order unit price."
                    )
                })

        product_codes = (
            set(po_quantities)
            | set(invoice_quantities)
            | set(received_quantities)
        )

        for product_code in product_codes:
            ordered = po_quantities.get(product_code, Decimal("0"))
            invoiced = invoice_quantities.get(product_code, Decimal("0"))
            received = received_quantities.get(product_code, Decimal("0"))

            if invoiced != ordered:
                discrepancies.append({
                    "type": "invoice_quantity_mismatch",
                    "severity": "medium",
                    "product_code": product_code,
                    "expected_value": float(ordered),
                    "actual_value": float(invoiced),
                    "description": f"Invoiced quantity does not match ordered quantity for {product_code}."
                })

            if invoiced > received:
                discrepancies.append({
                    "type": "unreceived_quantity",
                    "severity": "high",
                    "product_code": product_code,
                    "expected_value": float(received),
                    "actual_value": float(invoiced),
                    "description": f"Invoiced quantity exceeds accepted received quantity for {product_code}."
                })

        return {
            "matching_status": (
                "matched" if not discrepancies else "discrepancies_found"
            ),
            "discrepancy_count": len(discrepancies),
            "discrepancies": discrepancies
        }


three_way_matching_service = ThreeWayMatchingService()
