from fastapi import APIRouter

from app.api.v1 import admin, auth, chat, faq, sources, users

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(chat.router)
api_router.include_router(faq.router)
api_router.include_router(users.router)
api_router.include_router(sources.router)
api_router.include_router(admin.router)
