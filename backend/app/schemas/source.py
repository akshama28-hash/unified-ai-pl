from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl


class SourceCreate(BaseModel):
    type: str = Field(pattern="^(confluence|jira)$")
    name: str = Field(min_length=2, max_length=255)
    base_url: HttpUrl
    mcp_server_url: HttpUrl
    config: dict = {}
    is_enabled: bool = True


class SourceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    base_url: HttpUrl | None = None
    mcp_server_url: HttpUrl | None = None
    config: dict | None = None
    is_enabled: bool | None = None


class SourceRead(BaseModel):
    id: UUID
    type: str
    name: str
    base_url: str
    mcp_server_url: str
    config: dict
    is_enabled: bool
    last_synced_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class SyncJobRead(BaseModel):
    id: UUID
    source_id: UUID | None
    status: str
    started_at: datetime | None
    finished_at: datetime | None
    documents_synced: int
    chunks_indexed: int
    error_message: str | None
    created_at: datetime

    model_config = {"from_attributes": True}

