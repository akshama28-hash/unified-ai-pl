"""add credentials to sources

Revision ID: 202606170002
Revises: 202606170001
Create Date: 2026-06-17
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "202606170002"
down_revision = "202606170001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "sources",
        sa.Column("credentials", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="{}"),
    )
    op.drop_column("sources", "mcp_server_url")


def downgrade() -> None:
    op.add_column("sources", sa.Column("mcp_server_url", sa.String(length=500), nullable=False, server_default=""))
    op.drop_column("sources", "credentials")
