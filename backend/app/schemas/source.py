from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl


class SourceCredentials(BaseModel):
    email: str = Field(min_length=1)
    api_token: str = Field(min_length=1)
    project_key: str | None = None   # Jira only
    space_key: str | None = None     # Confluence only


class SourceCreate(BaseModel):
    type: str = Field(pattern="^(confluence|jira)$")
    name: str = Field(min_length=2, max_length=255)
    base_url: HttpUrl
    credentials: SourceCredentials
    config: dict = {}
    is_enabled: bool = True


class SourceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    base_url: HttpUrl | None = None
    credentials: SourceCredentials | None = None
    config: dict | None = None
    is_enabled: bool | None = None


class SourceRead(BaseModel):
    id: UUID
    type: str
    name: str
    base_url: str
    credentials: dict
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
