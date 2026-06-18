import hashlib
import math

from openai import AsyncOpenAI

from app.core.config import settings

EMBEDDING_DIMENSIONS = 1536


class EmbeddingService:
    def __init__(self) -> None:
        self.client = AsyncOpenAI(api_key=settings.openai_api_key or "missing", base_url=settings.openai_base_url)

    async def embed(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        if not settings.openai_api_key:
            return [self._deterministic_embedding(text) for text in texts]
        response = await self.client.embeddings.create(model=settings.openai_embedding_model, input=texts)
        return [item.embedding for item in response.data]

    def _deterministic_embedding(self, text: str) -> list[float]:
        digest = hashlib.sha256(text.encode("utf-8")).digest()
        values = [((digest[i % len(digest)] / 255.0) - 0.5) for i in range(EMBEDDING_DIMENSIONS)]
        norm = math.sqrt(sum(v * v for v in values)) or 1.0
        return [v / norm for v in values]

