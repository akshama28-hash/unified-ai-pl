from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.mcp.confluence import ConfluenceMCPClient
from app.mcp.jira import JiraMCPClient
from app.models.knowledge import Document, DocumentChunk, Source, SyncJob
from app.rag.chunking import chunk_text
from app.rag.embeddings import EmbeddingService


def normalize_mcp_document(raw: dict, source_type: str) -> dict:
    identifier = str(raw.get("id") or raw.get("key") or raw.get("url") or raw.get("title"))
    title = str(raw.get("title") or raw.get("summary") or identifier)
    content = str(raw.get("content") or raw.get("body") or raw.get("description") or raw.get("text") or "")
    url = str(raw.get("url") or raw.get("web_url") or raw.get("link") or "")
    return {"external_id": identifier, "title": title, "content": content, "url": url, "source_type": source_type, "metadata": raw}


class IndexingService:
    def __init__(self) -> None:
        self.embeddings = EmbeddingService()

    def client_for(self, source: Source):
        if source.type == "confluence":
            return ConfluenceMCPClient(source.mcp_server_url)
        if source.type == "jira":
            return JiraMCPClient(source.mcp_server_url)
        raise ValueError(f"Unsupported source type: {source.type}")

    async def sync_source(self, db: AsyncSession, source_id: UUID, query: str = "*") -> SyncJob:
        source = (await db.execute(select(Source).where(Source.id == source_id))).scalar_one()
        job = SyncJob(source_id=source.id, status="running", started_at=datetime.now(UTC))
        db.add(job)
        await db.flush()
        try:
            client = self.client_for(source)
            found = await client.search(query, limit=int(source.config.get("sync_limit", 50)))
            documents_synced = 0
            chunks_indexed = 0
            for item in found:
                identifier = str(item.get("id") or item.get("key") or item.get("external_id") or item.get("url") or "")
                if not identifier:
                    continue
                raw_doc = await client.read(identifier)
                doc_data = normalize_mcp_document({**item, **raw_doc}, source.type)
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

