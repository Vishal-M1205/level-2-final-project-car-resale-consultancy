from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Request, Security, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.dependencies.dependencies import get_auth_service, get_current_user
from app.core.rate_limiter import limiter
from app.schemas.auth import (
    Login,
    RefreshTokenRequest,
    RegisterResponse,
    RegisterUser,
    Token,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post(
    "/register/user",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a customer account",
    description="Registers a new customer user account and sends a welcome confirmation email.",
)
@limiter.limit("5/minute")
async def register_user(
    request: Request,
    service: Annotated[AuthService, Depends(get_auth_service)],
    user_data: RegisterUser,
    background_tasks: BackgroundTasks,
):
    """Register a new customer user, service available to public"""
    return await service.register_user(user_data, background_tasks=background_tasks)


@router.post(
    "/register/consultant",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a consultant account (Admin only)",
    description="Registers an official inspection consultant account. Restricted to Admin.",
)
async def register_consultant(
    service: Annotated[AuthService, Depends(get_auth_service)],
    consultant_data: RegisterUser,
    background_tasks: BackgroundTasks,
    current_user=Security(get_current_user, scopes=["user:create"]),
):
    """Register a new consultant"""
    return await service.register_consultant(consultant_data, background_tasks=background_tasks)


@router.post(
    "/login",
    response_model=Token,
    status_code=status.HTTP_200_OK,
    summary="OAuth2 user login",
    description="Authenticates customer, consultant, or admin credentials and returns JWT access and refresh tokens.",
)
@limiter.limit("5/minute")
async def login(
    request: Request,
    service: Annotated[AuthService, Depends(get_auth_service)],
    login_credentials: Annotated[OAuth2PasswordRequestForm, Depends()],
):
    """Login the user,consultant and admin returns the JWT Token"""
    return await service.login(
        Login(email=login_credentials.username, password=login_credentials.password)
    )


@router.post(
    "/refresh",
    response_model=Token,
    status_code=status.HTTP_200_OK,
    summary="Refresh access token",
    description="Generates a new access token using a valid unexpired refresh token.",
)
@limiter.limit("10/minute")
async def refresh_token(
    request: Request,
    refresh_request: RefreshTokenRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
):
    """Generate a new access token using a valid refresh token."""
    return await service.refresh_access_token(refresh_request.refresh_token)
