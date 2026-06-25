from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import require_roles
from app.db.session import get_db
from app.models.knowledge import Source, SyncJob
from app.models.user import User
from app.schemas.common import ApiResponse, Page
from app.schemas.source import SourceCreate, SourceRead, SourceUpdate, SyncJobRead
from app.services.audit import audit
from app.workers.sync import run_source_sync

router = APIRouter(prefix="/sources", tags=["sources"])


@router.get("/internal", include_in_schema=False)
async def list_sources_internal(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Source).where(Source.is_enabled == True).order_by(Source.created_at))).scalars().all()
    return {"data": {"items": [{"id": str(s.id), "type": s.type, "name": s.name, "base_url": str(s.base_url), "credentials": s.credentials, "config": s.config, "is_enabled": s.is_enabled} for s in rows]}}


@router.get("/sync-jobs", response_model=ApiResponse[Page[SyncJobRead]])
async def list_sync_jobs(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0), _: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    total = await db.scalar(select(func.count()).select_from(SyncJob))
    rows = (await db.execute(select(SyncJob).order_by(SyncJob.created_at.desc()).limit(limit).offset(offset))).scalars().all()
    return ApiResponse(data=Page(items=rows, total=total or 0, limit=limit, offset=offset))


@router.get("", response_model=ApiResponse[Page[SourceRead]])
async def list_sources(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0), _: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    total = await db.scalar(select(func.count()).select_from(Source))
    rows = (await db.execute(select(Source).order_by(Source.created_at.desc()).limit(limit).offset(offset))).scalars().all()
    return ApiResponse(data=Page(items=rows, total=total or 0, limit=limit, offset=offset))


@router.post("", response_model=ApiResponse[SourceRead])
async def create_source(payload: SourceCreate, user: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    data = payload.model_dump(mode="json")
    data["base_url"] = str(payload.base_url)
    source = Source(**data)
    db.add(source)
    await db.flush()
    await audit(db, user.id, "source.create", "source", str(source.id), {"type": source.type})
    await db.commit()
    await db.refresh(source)
    return ApiResponse(data=source)


@router.patch("/{source_id}", response_model=ApiResponse[SourceRead])
async def update_source(source_id: UUID, payload: SourceUpdate, user: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    source = (await db.execute(select(Source).where(Source.id == source_id))).scalar_one_or_none()
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")
    data = payload.model_dump(exclude_unset=True, mode="json")
    if "base_url" in data:
        data["base_url"] = str(payload.base_url)
    for key, value in data.items():
        setattr(source, key, value)
    await audit(db, user.id, "source.update", "source", str(source.id))
    await db.commit()
    await db.refresh(source)
    return ApiResponse(data=source)


@router.delete("/{source_id}", response_model=ApiResponse[dict])
async def delete_source(source_id: UUID, user: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    source = (await db.execute(select(Source).where(Source.id == source_id))).scalar_one_or_none()
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")
    await audit(db, user.id, "source.delete", "source", str(source.id), {"type": source.type, "name": source.name})
    await db.delete(source)
    await db.commit()
    return ApiResponse(data={"status": "deleted"})


@router.post("/{source_id}/sync", response_model=ApiResponse[dict])
async def trigger_sync(source_id: UUID, background_tasks: BackgroundTasks, user: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    source = (await db.execute(select(Source).where(Source.id == source_id))).scalar_one_or_none()
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")
    await audit(db, user.id, "source.sync_requested", "source", str(source.id))
    await db.commit()
    background_tasks.add_task(run_source_sync, source_id)
    return ApiResponse(data={"status": "queued"})
