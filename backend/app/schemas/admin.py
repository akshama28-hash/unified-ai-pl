from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class AuditLogRead(BaseModel):
    id: UUID
    user_id: UUID | None
    action: str
    resource_type: str
    resource_id: str | None
    metadata: dict = Field(validation_alias="event_metadata")
    created_at: datetime

    model_config = {"from_attributes": True}


class UsageSummary(BaseModel):
    total_prompt_tokens: int
    total_completion_tokens: int
    total_tokens: int
    request_count: int
