import json
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user
from app.db.session import get_db
from app.models.chat import Conversation, Feedback, Message
from app.models.user import User
from app.rag.orchestrator import RAGService
from app.schemas.chat import ChatRequest, ChatResponse, ConversationDetail, ConversationRead, FeedbackCreate, FeedbackRead
from app.schemas.common import ApiResponse, Page
from app.services.audit import audit

router = APIRouter(prefix="/chat", tags=["chat"])


@router.get("/conversations", response_model=ApiResponse[Page[ConversationRead]])
async def list_conversations(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    total = await db.scalar(select(func.count()).select_from(Conversation).where(Conversation.user_id == user.id))
    rows = (await db.execute(select(Conversation).where(Conversation.user_id == user.id).order_by(Conversation.updated_at.desc()).limit(limit).offset(offset))).scalars().all()
    return ApiResponse(data=Page(items=rows, total=total or 0, limit=limit, offset=offset))


@router.get("/conversations/{conversation_id}", response_model=ApiResponse[ConversationDetail])
async def get_conversation(conversation_id: UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    conversation = (await db.execute(select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user.id))).scalar_one_or_none()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return ApiResponse(data=conversation)


@router.delete("/conversations/{conversation_id}", response_model=ApiResponse[dict])
async def delete_conversation(conversation_id: UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    conversation = (await db.execute(select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user.id))).scalar_one_or_none()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await db.delete(conversation)
    await audit(db, user.id, "conversation.delete", "conversation", str(conversation_id))
    await db.commit()
    return ApiResponse(data={"status": "deleted"})


@router.post("", response_model=ApiResponse[ChatResponse])
async def ask(payload: ChatRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    try:
        conversation, message = await RAGService().ask(db, user, payload.question, payload.conversation_id, payload.source_types)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    await audit(db, user.id, "chat.ask", "conversation", str(conversation.id))
    await db.commit()
    return ApiResponse(data=ChatResponse(conversation_id=conversation.id, message=message))


@router.post("/stream")
async def ask_stream(payload: ChatRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    conversation, message = await RAGService().ask(db, user, payload.question, payload.conversation_id, payload.source_types)

    async def events():
        yield f"data: {json.dumps({'type': 'meta', 'conversation_id': str(conversation.id), 'message_id': str(message.id)})}\n\n"
        for word in message.content.split(" "):
            yield f"data: {json.dumps({'type': 'token', 'content': word + ' '})}\n\n"
        yield f"data: {json.dumps({'type': 'citations', 'citations': message.citations})}\n\n"
        yield "data: {\"type\":\"done\"}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")


@router.post("/feedback", response_model=ApiResponse[dict])
async def create_feedback(payload: FeedbackCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    message = (
        await db.execute(
            select(Message).join(Conversation).where(Message.id == payload.message_id, Conversation.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    db.add(Feedback(user_id=user.id, message_id=payload.message_id, rating=payload.rating, comment=payload.comment))
    await audit(db, user.id, "feedback.create", "message", str(payload.message_id), {"rating": payload.rating})
    await db.commit()
    return ApiResponse(data={"status": "recorded"})


@router.get("/feedback/submitted", response_model=ApiResponse[Page[FeedbackRead]])
async def list_feedback(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    base = select(Feedback).where(Feedback.user_id == user.id)
    total = await db.scalar(select(func.count()).select_from(Feedback).where(Feedback.user_id == user.id))
    rows = (await db.execute(base.order_by(Feedback.created_at.desc()).limit(limit).offset(offset))).scalars().all()
    return ApiResponse(data=Page(items=rows, total=total or 0, limit=limit, offset=offset))
