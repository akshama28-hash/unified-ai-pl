from uuid import UUID

from app.db.session import AsyncSessionLocal
from app.rag.indexer import IndexingService


async def run_source_sync(source_id: UUID) -> None:
    async with AsyncSessionLocal() as db:
        await IndexingService().sync_source(db, source_id)

