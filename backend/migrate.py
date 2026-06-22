"""Run once to apply migration 202606170002."""
import asyncio
import os
from dotenv import load_dotenv

load_dotenv(override=True)

import asyncpg


async def main():
    url = os.getenv("DATABASE_URL", "")
    # asyncpg uses postgresql:// not postgresql+asyncpg://
    url = url.replace("postgresql+asyncpg://", "postgresql://")

    conn = await asyncpg.connect(url)
    try:
        # Check if credentials column already exists
        exists = await conn.fetchval(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_name='sources' AND column_name='credentials'"
        )
        if exists:
            print("credentials column already exists — nothing to do.")
            return

        print("Adding credentials column...")
        await conn.execute("ALTER TABLE sources ADD COLUMN credentials JSONB NOT NULL DEFAULT '{}'")

        # Drop mcp_server_url if it still exists
        mcp_col = await conn.fetchval(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_name='sources' AND column_name='mcp_server_url'"
        )
        if mcp_col:
            print("Dropping mcp_server_url column...")
            await conn.execute("ALTER TABLE sources DROP COLUMN mcp_server_url")

        # Mark migration as applied in alembic_version
        version_exists = await conn.fetchval(
            "SELECT 1 FROM alembic_version WHERE version_num='202606170002'"
        )
        if not version_exists:
            await conn.execute(
                "UPDATE alembic_version SET version_num='202606170002' "
                "WHERE version_num='202606170001'"
            )

        print("Migration 202606170002 applied successfully.")
    finally:
        await conn.close()


asyncio.run(main())
