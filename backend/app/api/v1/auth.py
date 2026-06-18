from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from jwt import PyJWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user
from app.core.config import settings
from app.core.security import create_token, decode_token, verify_password
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, RefreshRequest, TokenPair
from app.schemas.common import ApiResponse
from app.schemas.user import UserRead
from app.services.audit import audit

router = APIRouter(prefix="/auth", tags=["auth"])


def issue_tokens(user: User) -> TokenPair:
    access = create_token(user.id, timedelta(minutes=settings.access_token_expire_minutes), "access", {"roles": user.role_names})
    refresh = create_token(user.id, timedelta(days=settings.refresh_token_expire_days), "refresh")
    return TokenPair(access_token=access, refresh_token=refresh)


@router.post("/login", response_model=ApiResponse[TokenPair])
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = (await db.execute(select(User).where(User.email == payload.email))).scalar_one_or_none()
    if not user or not user.is_active or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    user.last_login_at = datetime.now(UTC)
    await audit(db, user.id, "auth.login", "user", str(user.id))
    await db.commit()
    return ApiResponse(data=issue_tokens(user))


@router.post("/refresh", response_model=ApiResponse[TokenPair])
async def refresh(payload: RefreshRequest, db: AsyncSession = Depends(get_db)):
    try:
        decoded = decode_token(payload.refresh_token)
        if decoded.get("type") != "refresh":
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
        user_id = UUID(decoded["sub"])
    except (KeyError, ValueError, PyJWTError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
    user = (await db.execute(select(User).where(User.id == user_id, User.is_active.is_(True)))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
    return ApiResponse(data=issue_tokens(user))


@router.get("/me", response_model=ApiResponse[UserRead])
async def me(user: User = Depends(get_current_user)):
    return ApiResponse(data=user)

