from collections.abc import AsyncIterator

from openai import AsyncOpenAI

from app.core.config import settings

NOT_ENOUGH = "I could not find enough information in the connected sources."


class LLMService:
    def __init__(self) -> None:
        self.client = AsyncOpenAI(api_key=settings.openai_api_key or "missing", base_url=settings.openai_base_url)

    async def answer(self, question: str, context: str) -> tuple[str, dict[str, int]]:
        if not context.strip():
            return NOT_ENOUGH, {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
        if not settings.openai_api_key:
            first = context.split("\n\n")[0][:900]
            return f"{first}\n\nThis answer is grounded in the retrieved enterprise sources.", {"prompt_tokens": len(context.split()), "completion_tokens": 32, "total_tokens": len(context.split()) + 32}

        response = await self.client.chat.completions.create(
            model=settings.openai_model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a private enterprise knowledge assistant. Answer only from the provided context. "
                        f"If the context is insufficient, respond exactly: {NOT_ENOUGH}"
                    ),
                },
                {"role": "user", "content": f"Question: {question}\n\nContext:\n{context}"},
            ],
            temperature=0.1,
        )
        usage = response.usage
        return response.choices[0].message.content or NOT_ENOUGH, {
            "prompt_tokens": usage.prompt_tokens if usage else 0,
            "completion_tokens": usage.completion_tokens if usage else 0,
            "total_tokens": usage.total_tokens if usage else 0,
        }

    async def stream_answer(self, answer: str) -> AsyncIterator[str]:
        for token in answer.split(" "):
            yield token + " "

