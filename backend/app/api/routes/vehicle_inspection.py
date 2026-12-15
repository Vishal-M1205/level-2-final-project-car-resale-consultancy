from typing import Annotated

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Query,
    Request,
    Security,
    UploadFile,
    status,
)

from app.api.dependencies.dependencies import (
    get_current_user,
    get_vehicle_image_service,
    get_vehicle_inspection_service,
)
from app.core.rate_limiter import limiter
from app.schemas.vehicle_image import VehicleImageDeleteResponse, VehicleImageResponse
from app.schemas.vehicle_inspection import (
    AdminInspectionDetailResponse,
    CustomerInspectionFilterParams,
    InspectionCancelResponse,
    InspectionFilterParams,
    InspectionUnclaimResponse,
    PaginatedInspectionsResponse,
    VehicleInspectionClaim,
    VehicleInspectionDetailResponse,
    VehicleInspectionDetailSubmission,
)
from app.services.vehicle_image_service import VehicleImageService
from app.services.vehicle_inspection_service import VehicleInspectionService

router = APIRouter(prefix="/api/vehicle-inspections", tags=["Vehicle Inspections"])


@router.get(
    "/",
    response_model=PaginatedInspectionsResponse,
    status_code=status.HTTP_200_OK,
    summary="View vehicle inspections with filters",
    description="Retrieve a paginated list of vehicle inspections with optional filters for vehicle ID, status, consultant ID, and dates.",
)
async def get_all_inspections(
    filters: Annotated[InspectionFilterParams, Query()],
    service: Annotated[
        VehicleInspectionService, Depends(get_vehicle_inspection_service)
    ],
    current_user=Security(get_current_user, scopes=["inspection:read"]),
):
    """
    Retrieve a paginated list of vehicle inspections with optional filters:
    - vehicle_id: filter by vehicle ID
    - status: 'PENDING', 'COMPLETED', 'CANCELLED'
    - is_claimed: false (unassigned pool), true (claimed queue)
    - consultant_id: filter by assigned consultant ID (Admin only)
    - mine: true (claimed by current consultant)
    - inspection_date, vehicle_status, page, limit
    """
    return await service.get_all_inspections(filters=filters, current_user=current_user)


@router.get(
    "/my-inspections",
    response_model=PaginatedInspectionsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get inspections for current customer's vehicles",
    description="Retrieve a paginated list of vehicle inspections for the logged-in customer's vehicles.",
)
async def get_my_inspections(
    filters: Annotated[CustomerInspectionFilterParams, Query()],
    service: Annotated[
        VehicleInspectionService, Depends(get_vehicle_inspection_service)
    ],
    current_user=Security(get_current_user, scopes=["inspection:read_own"]),
):
    """
    Retrieve a paginated list of vehicle inspections for the logged-in customer's vehicles.
    """
    return await service.get_customer_inspections(
        filters=filters, current_user=current_user
    )


@router.get(
    "/{inspection_id}",
    response_model=AdminInspectionDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get full inspection details by ID",
    description="Retrieve complete details of a vehicle inspection including vehicle, consultant, and uploaded documents.",
)
async def get_inspection_by_id(
    inspection_id: int,
    service: Annotated[
        VehicleInspectionService, Depends(get_vehicle_inspection_service)
    ],
    current_user=Security(get_current_user, scopes=["inspection:read_own"]),
):
    """
    Retrieve complete details of a vehicle inspection including vehicle, consultant, and uploaded documents.
    """
    return await service.get_inspection_with_details(
        inspection_id=inspection_id,
        current_user=current_user,
    )


@router.post(
    "/{inspection_id}/claim",
    response_model=VehicleInspectionClaim,
    status_code=status.HTTP_200_OK,
    summary="Claim a pending vehicle inspection",
    description="Allows an authenticated consultant to claim an unassigned pending vehicle inspection.",
)
async def claim_vehicle_inspection(
    inspection_id: int,
    service: Annotated[
        VehicleInspectionService, Depends(get_vehicle_inspection_service)
    ],
    background_tasks: BackgroundTasks,
    current_user=Security(get_current_user, scopes=["inspection:claim"]),
):
    """Consultant claims an unassigned pending vehicle inspection."""
    return await service.claim_vehicle_inspection(
        inspection_id=inspection_id,
        consultant=current_user,
        background_tasks=background_tasks,
    )


@router.post(
    "/{inspection_id}/unclaim",
    response_model=InspectionUnclaimResponse,
    status_code=status.HTTP_200_OK,
    summary="Unclaim a vehicle inspection",
    description="Unclaim a pending vehicle inspection and return it to the unassigned pool. Consultants can only unclaim their own claimed inspections; Admins can unclaim any.",
)
async def unclaim_vehicle_inspection(
    inspection_id: int,
    service: Annotated[
        VehicleInspectionService, Depends(get_vehicle_inspection_service)
    ],
    current_user=Security(get_current_user, scopes=["inspection:claim"]),
):
    """
    Unclaim a pending vehicle inspection and return it to the unassigned pool.
    Consultants can only unclaim their own claimed inspections; Admins can unclaim any.
    """
    return await service.unclaim_vehicle_inspection(
        inspection_id=inspection_id,
        user=current_user,
    )


@router.patch(
    "/{inspection_id}/cancel",
    response_model=InspectionCancelResponse,
    status_code=status.HTTP_200_OK,
    summary="Cancel a vehicle inspection",
    description="Cancel an inspection (Admin only). Marks inspection as CANCELLED and moves the vehicle to rejected.",
)
async def cancel_vehicle_inspection(
    inspection_id: int,
    service: Annotated[
        VehicleInspectionService, Depends(get_vehicle_inspection_service)
    ],
    background_tasks: BackgroundTasks,
    current_user=Security(get_current_user, scopes=["inspection:update"]),
):
    """
    Cancel an inspection (Admin only).
    Marks inspection as CANCELLED and moves the vehicle to 'rejected'.
    """
    return await service.cancel_vehicle_inspection(
        inspection_id=inspection_id,
        user=current_user,
        background_tasks=background_tasks,
    )


@router.put(
    "/{inspection_id}",
    response_model=VehicleInspectionDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Submit or update vehicle inspection report",
    description="Submit initial completed inspection report or update existing report details. Auto-syncs listed_price if vehicle is approved.",
)
async def submit_or_update_inspection(
    inspection_id: int,
    report_data: VehicleInspectionDetailSubmission,
    service: Annotated[
        VehicleInspectionService, Depends(get_vehicle_inspection_service)
    ],
    current_user=Security(get_current_user, scopes=["inspection:update"]),
):
    """
    Submit initial completed inspection report OR update existing report details:
    - If PENDING: consultant submits report -> moves status to 'COMPLETED'.
    - If COMPLETED & vehicle 'submitted': consultant or Admin can update details.
    - If COMPLETED & vehicle 'approved' / 'rejected': Admin ONLY can update details.
    - Auto-syncs listed_price if vehicle is approved.
    """
    return await service.replace_vehicle_inspection(
        inspection_id=inspection_id,
        report_data=report_data,
        user=current_user,
    )


@router.post(
    "/{inspection_id}/images",
    response_model=list[VehicleImageResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Upload vehicle photos for an inspection",
    description="Upload one or more car photos (JPG, JPEG, PNG, WEBP, max 5MB each). Claiming consultant can upload while vehicle is submitted; Admin can upload anytime.",
)
@limiter.limit("20/minute")
async def upload_inspection_images(
    request: Request,
    inspection_id: int,
    files: Annotated[
        list[UploadFile], File(description="Vehicle image files (JPG, PNG, WEBP)")
    ],
    service: Annotated[VehicleImageService, Depends(get_vehicle_image_service)],
    current_user=Security(get_current_user, scopes=["inspection:update"]),
):
    return await service.upload_inspection_images(
        inspection_id=inspection_id,
        files=files,
        user=current_user,
    )


@router.delete(
    "/{inspection_id}/images/{image_id}",
    response_model=VehicleImageDeleteResponse,
    status_code=status.HTTP_200_OK,
    summary="Delete a vehicle photo",
    description="Delete an uploaded vehicle photo. Claiming consultant can delete while vehicle is submitted; Admin can delete anytime.",
)
async def delete_inspection_image(
    inspection_id: int,
    image_id: int,
    service: Annotated[VehicleImageService, Depends(get_vehicle_image_service)],
    current_user=Security(get_current_user, scopes=["inspection:update"]),
):
    return await service.delete_vehicle_image(
        inspection_id=inspection_id,
        image_id=image_id,
        user=current_user,
    )
