from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class Citation(BaseModel):
    source_type: str
    title: str
    url: str
    snippet: str


class MessageRead(BaseModel):
    id: UUID
    conversation_id: UUID
    role: str
    content: str
    citations: list[Citation] = []
    created_at: datetime

    model_config = {"from_attributes": True}


class ConversationRead(BaseModel):
    id: UUID
    title: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ConversationDetail(ConversationRead):
    messages: list[MessageRead]


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=8000)
    conversation_id: UUID | None = None
    source_types: list[str] = Field(default_factory=list)


class ChatResponse(BaseModel):
    conversation_id: UUID
    message: MessageRead


class FeedbackCreate(BaseModel):
    message_id: UUID
    rating: int = Field(ge=-1, le=1)
    comment: str | None = Field(default=None, max_length=2000)


class FeedbackRead(BaseModel):
    id: UUID
    message_id: UUID
    rating: int
    comment: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class AdminFeedbackRead(BaseModel):
    id: UUID
    user_id: UUID
    user_email: str
    message_id: UUID
    message_excerpt: str
    rating: int
    comment: str | None
    created_at: datetime
