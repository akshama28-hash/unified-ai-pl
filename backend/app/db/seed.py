import asyncio

from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import AsyncSessionLocal
from app.models.user import Role, User


async def seed() -> None:
    async with AsyncSessionLocal() as db:
        admin_role = (await db.execute(select(Role).where(Role.name == "Admin"))).scalar_one_or_none()
        user_role = (await db.execute(select(Role).where(Role.name == "User"))).scalar_one_or_none()
        if not admin_role:
            admin_role = Role(name="Admin", description="Platform administrators")
            db.add(admin_role)
        if not user_role:
            user_role = Role(name="User", description="Knowledge assistant users")
            db.add(user_role)
        await db.flush()

        admin = (await db.execute(select(User).where(User.email == settings.seed_admin_email))).scalar_one_or_none()
        if not admin:
            admin = User(
                email=settings.seed_admin_email,
                full_name="Platform Admin",
                hashed_password=hash_password(settings.seed_admin_password),
                roles=[admin_role, user_role],
            )
            db.add(admin)
        await db.commit()


if __name__ == "__main__":
    asyncio.run(seed())
