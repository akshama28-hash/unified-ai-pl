from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import require_roles
from app.db.session import get_db
from app.models.audit import AuditLog
from app.models.chat import TokenUsage
from app.models.user import User
from app.schemas.admin import AuditLogRead, UsageSummary
from app.schemas.common import ApiResponse, Page

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/audit-logs", response_model=ApiResponse[Page[AuditLogRead]])
async def audit_logs(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0), _: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    total = await db.scalar(select(func.count()).select_from(AuditLog))
    rows = (await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).offset(offset))).scalars().all()
    return ApiResponse(data=Page(items=rows, total=total or 0, limit=limit, offset=offset))


@router.get("/usage", response_model=ApiResponse[UsageSummary])
async def usage(_: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    row = (
        await db.execute(
            select(
                func.coalesce(func.sum(TokenUsage.prompt_tokens), 0),
                func.coalesce(func.sum(TokenUsage.completion_tokens), 0),
                func.coalesce(func.sum(TokenUsage.total_tokens), 0),
                func.count(TokenUsage.id),
            )
        )
    ).one()
    return ApiResponse(data=UsageSummary(total_prompt_tokens=row[0], total_completion_tokens=row[1], total_tokens=row[2], request_count=row[3]))

