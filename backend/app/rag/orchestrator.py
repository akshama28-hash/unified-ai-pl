from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.chat import Conversation, Message, TokenUsage
from app.models.knowledge import Document, DocumentChunk
from app.models.user import User
from app.rag.embeddings import EmbeddingService
from app.rag.llm import LLMService, NOT_ENOUGH
from app.schemas.chat import Citation


class RAGService:
    def __init__(self) -> None:
        self.embeddings = EmbeddingService()
        self.llm = LLMService()

    async def retrieve(self, db: AsyncSession, question: str, top_k: int = 6, source_types: list[str] | None = None) -> list[tuple[DocumentChunk, Document]]:
        query_vector = (await self.embeddings.embed([question]))[0]
        stmt = select(DocumentChunk, Document).join(Document, Document.id == DocumentChunk.document_id)
        if source_types:
            stmt = stmt.where(Document.source_type.in_(source_types))
        rows = list((await db.execute(stmt)).all())
        rows.sort(key=lambda row: _cosine_distance(query_vector, row[0].embedding))
        return rows[:top_k]

    async def ask(self, db: AsyncSession, user: User, question: str, conversation_id: UUID | None = None, source_types: list[str] | None = None) -> tuple[Conversation, Message]:
        if conversation_id:
            conversation = (
                await db.execute(select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user.id))
            ).scalar_one_or_none()
            if conversation is None:
                raise ValueError("Conversation not found")
        else:
            conversation = Conversation(user_id=user.id, title=question[:80])
            db.add(conversation)
            await db.flush()

        db.add(Message(conversation_id=conversation.id, role="user", content=question, citations=[]))
        retrieved = await self.retrieve(db, question, source_types=source_types)
        context_blocks: list[str] = []
        citations: list[Citation] = []
        for chunk, doc in retrieved:
            context_blocks.append(f"[{len(citations) + 1}] {doc.title}\nURL: {doc.url}\n{chunk.content}")
            citations.append(Citation(source_type=doc.source_type, title=doc.title, url=doc.url, snippet=chunk.content[:320]))
        context = "\n\n".join(context_blocks)
        answer, usage = await self.llm.answer(question, context)
        if answer.strip() == NOT_ENOUGH:
            citations = []
        assistant = Message(conversation_id=conversation.id, role="assistant", content=answer, citations=[c.model_dump() for c in citations])
        db.add(assistant)
        db.add(TokenUsage(user_id=user.id, conversation_id=conversation.id, model="configured-llm", **usage))
        await db.commit()
        await db.refresh(conversation)
        await db.refresh(assistant)
        return conversation, assistant


def _cosine_distance(left: list[float], right: list[float]) -> float:
    dot = sum(a * b for a, b in zip(left, right, strict=False))
    left_norm = sum(a * a for a in left) ** 0.5
    right_norm = sum(b * b for b in right) ** 0.5
    if not left_norm or not right_norm:
        return 1.0
    return 1.0 - (dot / (left_norm * right_norm))
