from uuid import UUID
import html
import re

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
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

    async def _call_mcp_server(self, question: str, local_context: str) -> tuple[str | None, list[Citation]]:
        import logging
        logger = logging.getLogger(__name__)
        try:
            async with httpx.AsyncClient(timeout=180) as client:
                resp = await client.post(
                    f"{settings.mcp_server_url.rstrip('/')}/ask",
                    json={"question": question, "local_context": local_context},
                )
                resp.raise_for_status()
                data = resp.json()
                answer = data.get("answer", "")
                logger.info("[MCP] answer length=%d", len(answer))
                return answer, _parse_mcp_citations(answer)
        except Exception as exc:
            logger.error("[MCP] _call_mcp_server failed: %s", exc, exc_info=True)
            return None, []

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

        # --- local vector store retrieval ---
        retrieved = await self.retrieve(db, question, source_types=source_types)
        context_blocks: list[str] = []
        citations: list[Citation] = []
        seen_urls: set[str] = set()
        for chunk, doc in retrieved:
            context_blocks.append(f"[{len(context_blocks) + 1}] {doc.title}\nURL: {doc.url}\n{chunk.content}")
            if doc.url not in seen_urls:
                seen_urls.add(doc.url)
                clean_snippet = _strip_html(chunk.content[:320])
                citations.append(Citation(source_type=doc.source_type, title=doc.title, url=doc.url, snippet=clean_snippet))
        local_context = "\n\n".join(context_blocks)

        print(f"[RAG] retrieved={len(retrieved)} local_context_len={len(local_context)}", flush=True)

        # --- skip LLM and go straight to MCP if no local context ---
        if not local_context.strip():
            answer = NOT_ENOUGH
            usage = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
        else:
            answer, usage = await self.llm.answer(question, local_context)

        print(f"[RAG] after_llm answer={answer[:80]!r}", flush=True)

        # --- fallback: live Jira/Confluence via MCP agent ---
        if answer.strip() == NOT_ENOUGH:
            print(f"[RAG] calling MCP server at {settings.mcp_server_url}", flush=True)
            mcp_answer, mcp_citations = await self._call_mcp_server(question, local_context)
            print(f"[RAG] mcp_answer={repr(mcp_answer[:80] if mcp_answer else None)} citations={len(mcp_citations)}", flush=True)
            if mcp_answer and mcp_answer.strip() and mcp_answer.strip() != NOT_ENOUGH:
                answer = mcp_answer
                citations = mcp_citations
                usage = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}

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


def _strip_html(text: str) -> str:
    text = html.unescape(text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def _parse_mcp_citations(text: str) -> list[Citation]:
    from app.core.config import settings
    citations: list[Citation] = []
    seen: set[str] = set()

    url_re = re.compile(r"https?://[^\s)>\]\|]+")

    # Prefer any atlassian domain found in text, fall back to settings
    domain_match = re.search(r"https?://[a-zA-Z0-9.-]+\.atlassian\.net", text)
    jira_domain = domain_match.group(0) if domain_match else settings.jira_base_url.rstrip("/")

    # Build issue key -> explicit URL map from any URLs in the text
    key_to_url: dict[str, str] = {}
    for url in url_re.findall(text):
        m = re.search(r"/browse/([A-Z][A-Z0-9_]+-\d+)", url)
        if m:
            key_to_url[m.group(1)] = url

    # Match Jira issue lines: "- KEY-123: summary (Status) — url" or without url
    jira_re = re.compile(
        r"[-*]?\s*([A-Z][A-Z0-9_]+-\d+)[:\s\-–—]+([^\n(\[]+?)(?:\s*\(([^)]+)\))?(?:\s*[—\-]+\s*(https?://[^\s]+))?",
        re.MULTILINE,
    )
    for m in jira_re.finditer(text):
        key = m.group(1).strip()
        summary = m.group(2).strip().rstrip(" -–—")
        status = (m.group(3) or "").strip()
        url = m.group(4) or key_to_url.get(key) or f"{jira_domain}/browse/{key}"
        snippet = f"{key}: {summary}" + (f" ({status})" if status else "")
        if key not in seen:
            seen.add(key)
            citations.append(Citation(source_type="jira", title=f"{key}: {summary}", url=url.strip(), snippet=snippet))

    # Confluence markdown links: [title](https://.../wiki/...)
    conf_md_re = re.compile(r"\[([^\]]+)\]\((https?://[^)]+)\)")
    for m in conf_md_re.finditer(text):
        title = m.group(1).strip()
        url = m.group(2).strip()
        if url not in seen:
            seen.add(url)
            citations.append(Citation(source_type="confluence", title=title, url=url, snippet=title))

    # Confluence bare URLs containing /wiki/
    for url in url_re.findall(text):
        if "/wiki/" in url and url not in seen:
            seen.add(url)
            citations.append(Citation(source_type="confluence", title=url, url=url, snippet=url))

    return citations
