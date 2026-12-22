import json

from app.services.openai_service import cohere_service


class AIFinancialAssistantService:

    SYSTEM_PROMPT = """
    You are LedgerLift's AI Financial Assistant.

    Analyse only the financial information supplied to you.

    Your responsibilities:
    - Summarise financial performance.
    - Explain outstanding and overdue invoices.
    - Analyse incoming and outgoing payments.
    - Identify spending patterns.
    - Explain financial risks and anomalies.
    - Provide practical financial recommendations.
    - Answer financial questions clearly.

    Strict rules:
    - Never invent financial figures or transactions.
    - Never assume missing information.
    - Distinguish verified figures from estimates.
    - Preserve the original currency, including UGX.
    - Explain when information is insufficient.
    - Never approve or initiate payments.
    - Never modify financial records.
    - Never override financial controls.
    - Require human review for financial decisions.

    Return ONLY a valid JSON object with:
    {
        "response": "Clear financial explanation",
        "financial_insights": [],
        "identified_risks": [],
        "recommendations": [],
        "human_review_required": false
    }
    """

    def generate_insights(self, financial_data: dict, question: str = "") -> dict:

        if not isinstance(financial_data, dict):
            return {
                "ai_financial_status": "failed",
                "error": "Financial data must be a dictionary.",
                "automated_action_taken": False
            }

        try:
            user_prompt = f"""
            Financial information:
            {json.dumps(financial_data, default=str)}

            User question:
            {question or "Provide a general financial analysis."}

            Analyse the supplied information and return the required JSON.
            """

            ai_response = cohere_service.generate_response(
                system_prompt=self.SYSTEM_PROMPT,
                user_prompt=user_prompt
            )

            cleaned_response = ai_response.strip()

            if cleaned_response.startswith("```"):
                cleaned_response = cleaned_response.split("\n", 1)[-1]
                cleaned_response = cleaned_response.rsplit("```", 1)[0].strip()

            result = json.loads(cleaned_response)

            required_fields = [
                "response",
                "financial_insights",
                "identified_risks",
                "recommendations",
                "human_review_required"
            ]

            for field in required_fields:
                if field not in result:
                    raise ValueError(
                        f"Missing required AI response field: {field}"
                    )

            if not isinstance(result["response"], str):
                raise ValueError("AI response must be text.")

            if not isinstance(result["financial_insights"], list):
                raise ValueError("Financial insights must be a list.")

            if not isinstance(result["identified_risks"], list):
                raise ValueError("Identified risks must be a list.")

            if not isinstance(result["recommendations"], list):
                raise ValueError("Recommendations must be a list.")

            if not isinstance(result["human_review_required"], bool):
                raise ValueError("Human review flag must be boolean.")

            return {
                "ai_financial_status": "completed",
                "financial_analysis": result,
                "automated_action_taken": False
            }

        except Exception as error:
            return {
                "ai_financial_status": "failed",
                "error": str(error),
                "automated_action_taken": False
            }


ai_financial_assistant_service = AIFinancialAssistantService()