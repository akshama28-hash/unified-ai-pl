from datetime import datetime
from io import BytesIO

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from openpyxl import Workbook

from app.auth.dependencies import require_roles
from app.db.session import get_db
from app.models.audit import AuditLog
from app.models.chat import Feedback, Message, TokenUsage
from app.models.user import User
from app.schemas.admin import AuditLogRead, UsageSummary
from app.schemas.chat import AdminFeedbackRead
from app.schemas.common import ApiResponse, Page

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/audit-logs", response_model=ApiResponse[Page[AuditLogRead]])
async def audit_logs(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    action: str | None = None,
    resource_type: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    _: User = Depends(require_roles("Admin")),
    db: AsyncSession = Depends(get_db),
):
    filters = []
    if action:
        filters.append(AuditLog.action.ilike(f"%{action}%"))
    if resource_type:
        filters.append(AuditLog.resource_type == resource_type)
    if date_from:
        filters.append(AuditLog.created_at >= date_from)
    if date_to:
        filters.append(AuditLog.created_at <= date_to)
    total = await db.scalar(select(func.count()).select_from(AuditLog).where(*filters))
    rows = (await db.execute(select(AuditLog).where(*filters).order_by(AuditLog.created_at.desc()).limit(limit).offset(offset))).scalars().all()
    return ApiResponse(data=Page(items=rows, total=total or 0, limit=limit, offset=offset))


@router.get("/audit-logs/export")
async def export_audit_logs(
    action: str | None = None,
    resource_type: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    _: User = Depends(require_roles("Admin")),
    db: AsyncSession = Depends(get_db),
):
    filters = []
    if action:
        filters.append(AuditLog.action.ilike(f"%{action}%"))
    if resource_type:
        filters.append(AuditLog.resource_type == resource_type)
    if date_from:
        filters.append(AuditLog.created_at >= date_from)
    if date_to:
        filters.append(AuditLog.created_at <= date_to)
    rows = (await db.execute(select(AuditLog).where(*filters).order_by(AuditLog.created_at.desc()))).scalars().all()
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Audit Logs"
    sheet.append(["Created At", "User ID", "Action", "Resource Type", "Resource ID", "Metadata"])
    for row in rows:
        sheet.append([str(row.created_at), str(row.user_id or ""), row.action, row.resource_type, row.resource_id or "", str(row.event_metadata)])
    stream = BytesIO()
    workbook.save(stream)
    stream.seek(0)
    return StreamingResponse(stream, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", headers={"Content-Disposition": "attachment; filename=audit_logs.xlsx"})


@router.get("/feedback", response_model=ApiResponse[Page[AdminFeedbackRead]])
async def all_feedback(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    rating: str | None = Query(default=None, pattern="^(helpful|needs_improvement)$"),
    search: str | None = None,
    _: User = Depends(require_roles("Admin")),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Feedback, User, Message).join(User, User.id == Feedback.user_id).join(Message, Message.id == Feedback.message_id)
    filters = []
    if rating == "helpful":
        filters.append(Feedback.rating > 0)
    if rating == "needs_improvement":
        filters.append(Feedback.rating < 0)
    if search:
        pattern = f"%{search}%"
        filters.append((User.email.ilike(pattern)) | (Feedback.comment.ilike(pattern)) | (Message.content.ilike(pattern)))
    total = await db.scalar(select(func.count()).select_from(Feedback).join(User, User.id == Feedback.user_id).join(Message, Message.id == Feedback.message_id).where(*filters))
    rows = (await db.execute(stmt.where(*filters).order_by(Feedback.created_at.desc()).limit(limit).offset(offset))).all()
    items = [
        AdminFeedbackRead(
            id=feedback.id,
            user_id=user.id,
            user_email=user.email,
            message_id=message.id,
            message_excerpt=message.content[:240],
            rating=feedback.rating,
            comment=feedback.comment,
            created_at=feedback.created_at,
        )
        for feedback, user, message in rows
    ]
    return ApiResponse(data=Page(items=items, total=total or 0, limit=limit, offset=offset))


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
