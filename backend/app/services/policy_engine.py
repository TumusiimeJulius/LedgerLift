
from decimal import Decimal


class PolicyEngine:

    @staticmethod
    def evaluate_invoice(
        invoice: dict,
        purchase_order: dict,
        policies: list
    ) -> dict:

        violations = []
        requires_approval = False

        invoice_amount = Decimal(str(invoice.get("total_amount", 0)))
        po_amount = Decimal(str(purchase_order.get("total_amount", 0)))

        for policy in policies:

            if not policy.get("is_active", True):
                continue

            rules = policy.get("policy_rules", {})

            if rules.get("require_po_match", False):
                if invoice.get("purchase_order_id") != purchase_order.get("id"):
                    violations.append({
                        "policy": policy.get("policy_name"),
                        "rule": "require_po_match",
                        "description": "Invoice must reference the correct purchase order."
                    })
                    requires_approval = True

            max_variance = Decimal(
                str(rules.get("max_variance_percentage", 0))
            )

            if po_amount > 0 and max_variance > 0:
                variance = (
                    abs(invoice_amount - po_amount) / po_amount
                ) * Decimal("100")

                if variance > max_variance:
                    violations.append({
                        "policy": policy.get("policy_name"),
                        "rule": "max_variance_percentage",
                        "allowed_variance": float(max_variance),
                        "actual_variance": float(variance),
                        "description": "Invoice exceeds the permitted price variance."
                    })

                    if rules.get("require_approval_above_limit", True):
                        requires_approval = True

            required_currency = rules.get("currency")

            if required_currency:
                if invoice.get("currency") != required_currency:
                    violations.append({
                        "policy": policy.get("policy_name"),
                        "rule": "currency",
                        "expected_currency": required_currency,
                        "actual_currency": invoice.get("currency"),
                        "description": "Invoice currency does not match policy."
                    })
                    requires_approval = True

        return {
            "policy_status": "violations_found" if violations else "compliant",
            "requires_approval": requires_approval,
            "violation_count": len(violations),
            "violations": violations
        }


policy_engine = PolicyEngine()
