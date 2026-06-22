from datetime import UTC, datetime
import html
import re
from uuid import UUID

import httpx
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.knowledge import Document, DocumentChunk, Source, SyncJob
from app.rag.chunking import chunk_text
from app.rag.embeddings import EmbeddingService


def _strip_html(text: str) -> str:
    text = html.unescape(text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def normalize_mcp_document(raw: dict, source_type: str) -> dict:
    identifier = str(raw.get("id") or raw.get("key") or raw.get("url") or raw.get("title"))
    title = str(raw.get("title") or raw.get("summary") or identifier)
    status = ""
    if isinstance(raw.get("status"), dict):
        status = raw["status"].get("name", "")
    elif isinstance(raw.get("status"), str):
        status = raw["status"]
    content_parts = [title]
    if raw.get("description"):
        content_parts.append(str(raw["description"]))
    if status:
        content_parts.append(f"Status: {status}")
    if raw.get("issue_type") and isinstance(raw["issue_type"], dict):
        content_parts.append(f"Type: {raw['issue_type'].get('name', '')}")
    if raw.get("priority") and isinstance(raw["priority"], dict):
        content_parts.append(f"Priority: {raw['priority'].get('name', '')}")
    content = _strip_html(" | ".join(p for p in content_parts if p))
    key = raw.get("key", "")
    base_url = str(raw.get("base_url", "") or "")
    url = str(raw.get("url") or raw.get("web_url") or raw.get("link") or (f"{base_url}/browse/{key}" if key and base_url else ""))
    return {"external_id": identifier, "title": title, "content": content, "url": url, "source_type": source_type, "metadata": raw}


class IndexingService:
    def __init__(self) -> None:
        self.embeddings = EmbeddingService()

    async def _fetch_documents(self, source: Source) -> list[dict]:
        payload = {
            "type": source.type,
            "base_url": str(source.base_url),
            "credentials": source.credentials or {},
            "limit": int(source.config.get("sync_limit", 50)),
        }
        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(f"{settings.mcp_server_url.rstrip('/')}/sync", json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"mcp_server /sync {resp.status_code}: {resp.text[:500]}")
            data = resp.json()
            items = data.get("items", [])
            return items

    async def sync_source(self, db: AsyncSession, source_id: UUID, query: str = "") -> SyncJob:
        source = (await db.execute(select(Source).where(Source.id == source_id))).scalar_one()
        job = SyncJob(source_id=source.id, status="running", started_at=datetime.now(UTC))
        db.add(job)
        await db.flush()
        try:
            found = await self._fetch_documents(source)
            documents_synced = 0
            chunks_indexed = 0
            for item in found:
                identifier = str(item.get("id") or item.get("key") or item.get("external_id") or item.get("url") or "")
                if not identifier:
                    continue
                doc_data = normalize_mcp_document(item, source.type)
                if not doc_data["content"]:
                    continue
                existing = (
                    await db.execute(select(Document).where(Document.source_id == source.id, Document.external_id == doc_data["external_id"]))
                ).scalar_one_or_none()
                document = existing or Document(source_id=source.id, external_id=doc_data["external_id"], source_type=source.type, title=doc_data["title"], url=doc_data["url"], content=doc_data["content"])
                document.title = doc_data["title"]
                document.url = doc_data["url"]
                document.content = doc_data["content"]
                document.doc_metadata = doc_data["metadata"]
                document.indexed_at = datetime.now(UTC)
                db.add(document)
                await db.flush()
                await db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == document.id))
                chunks = chunk_text(document.content)
                vectors = await self.embeddings.embed(chunks)
                for idx, (chunk, vector) in enumerate(zip(chunks, vectors, strict=False)):
                    db.add(DocumentChunk(document_id=document.id, chunk_index=idx, content=chunk, embedding=vector))
                documents_synced += 1
                chunks_indexed += len(chunks)
            source.last_synced_at = datetime.now(UTC)
            job.status = "succeeded"
            job.documents_synced = documents_synced
            job.chunks_indexed = chunks_indexed
            job.finished_at = datetime.now(UTC)
        except Exception as exc:
            job.status = "failed"
            job.error_message = str(exc)
            job.finished_at = datetime.now(UTC)
        await db.commit()
        await db.refresh(job)
        return job
