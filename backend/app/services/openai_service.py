
import cohere

from app.core.config import settings


class CohereService:

    def __init__(self):
        self.client = (
            cohere.ClientV2(api_key=settings.COHERE_API_KEY)
            if settings.COHERE_API_KEY
            else None
        )

    def generate_response(
        self,
        system_prompt: str,
        user_prompt: str,
        model: str = "command-r-08-2024",
    ) -> str:

        if not self.client:
            raise RuntimeError("Cohere API key is not configured.")

        response = self.client.chat(
            model=model,
            messages=[
                {
                    "role": "system",
                    "content": system_prompt,
                },
                {
                    "role": "user",
                    "content": user_prompt,
                },
            ],
            temperature=0.2,
        )

        content = response.message.content

        if not content:
            raise RuntimeError("Cohere returned an empty response.")

        return content[0].text.strip()


cohere_service = CohereService()
