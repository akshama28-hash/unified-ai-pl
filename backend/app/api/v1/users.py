from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import require_roles
from app.core.security import hash_password
from app.db.session import get_db
from app.models.user import Role, User
from app.schemas.common import ApiResponse, Page
from app.schemas.user import RoleCreate, RoleRead, RoleUpdate, UserCreate, UserRead, UserUpdate
from app.services.audit import audit

router = APIRouter(prefix="/users", tags=["users"])


async def roles_by_name(db: AsyncSession, names: list[str]) -> list[Role]:
    roles = (await db.execute(select(Role).where(Role.name.in_(names)))).scalars().all()
    missing = set(names) - {role.name for role in roles}
    if missing:
        raise HTTPException(status_code=400, detail=f"Unknown roles: {', '.join(sorted(missing))}")
    return roles


@router.get("", response_model=ApiResponse[Page[UserRead]])
async def list_users(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0), _: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    total = await db.scalar(select(func.count()).select_from(User))
    rows = (await db.execute(select(User).order_by(User.created_at.desc()).limit(limit).offset(offset))).scalars().all()
    return ApiResponse(data=Page(items=rows, total=total or 0, limit=limit, offset=offset))


@router.post("", response_model=ApiResponse[UserRead])
async def create_user(payload: UserCreate, actor: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    if await db.scalar(select(User.id).where(User.email == payload.email)):
        raise HTTPException(status_code=409, detail="Email already exists")
    user = User(email=payload.email, full_name=payload.full_name, hashed_password=hash_password(payload.password), roles=await roles_by_name(db, payload.role_names))
    db.add(user)
    await db.flush()
    await audit(db, actor.id, "user.create", "user", str(user.id))
    await db.commit()
    await db.refresh(user)
    return ApiResponse(data=user)


@router.patch("/{user_id}", response_model=ApiResponse[UserRead])
async def update_user(user_id: UUID, payload: UserUpdate, actor: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    data = payload.model_dump(exclude_unset=True)
    if "role_names" in data and data["role_names"] is not None:
        user.roles = await roles_by_name(db, data.pop("role_names"))
    for key, value in data.items():
        setattr(user, key, value)
    await audit(db, actor.id, "user.update", "user", str(user.id))
    await db.commit()
    await db.refresh(user)
    return ApiResponse(data=user)


@router.delete("/{user_id}", response_model=ApiResponse[dict])
async def delete_user(user_id: UUID, actor: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == actor.id:
        raise HTTPException(status_code=400, detail="Administrators cannot remove their own account")
    await db.delete(user)
    await audit(db, actor.id, "user.delete", "user", str(user_id))
    await db.commit()
    return ApiResponse(data={"status": "deleted"})


@router.get("/roles", response_model=ApiResponse[list[RoleRead]])
async def list_roles(_: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    roles = (await db.execute(select(Role).order_by(Role.name))).scalars().all()
    return ApiResponse(data=roles)


@router.post("/roles", response_model=ApiResponse[RoleRead])
async def create_role(payload: RoleCreate, actor: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    if await db.scalar(select(Role.id).where(Role.name == payload.name)):
        raise HTTPException(status_code=409, detail="Role already exists")
    role = Role(**payload.model_dump())
    db.add(role)
    await db.flush()
    await audit(db, actor.id, "role.create", "role", str(role.id))
    await db.commit()
    await db.refresh(role)
    return ApiResponse(data=role)


@router.patch("/roles/{role_id}", response_model=ApiResponse[RoleRead])
async def update_role(role_id: UUID, payload: RoleUpdate, actor: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    role = (await db.execute(select(Role).where(Role.id == role_id))).scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    if role.name in {"Admin", "User"} and payload.name and payload.name != role.name:
        raise HTTPException(status_code=400, detail="Built-in roles cannot be renamed")
    if payload.name and payload.name != role.name and await db.scalar(select(Role.id).where(Role.name == payload.name)):
        raise HTTPException(status_code=409, detail="Role already exists")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(role, key, value)
    await audit(db, actor.id, "role.update", "role", str(role.id))
    await db.commit()
    await db.refresh(role)
    return ApiResponse(data=role)


@router.delete("/roles/{role_id}", response_model=ApiResponse[dict])
async def delete_role(role_id: UUID, actor: User = Depends(require_roles("Admin")), db: AsyncSession = Depends(get_db)):
    role = (await db.execute(select(Role).where(Role.id == role_id))).scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    if role.name in {"Admin", "User"}:
        raise HTTPException(status_code=400, detail="Built-in roles cannot be deleted")
    await db.delete(role)
    await audit(db, actor.id, "role.delete", "role", str(role_id))
    await db.commit()
    return ApiResponse(data={"status": "deleted"})
