from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import (
    BadRequestException,
    ForbiddenException,
    NotFoundException,
)
from app.models.user import User
from app.models.vehicle_listing import VehicleListing
from app.repositories.interfaces.user_interface import UserInterface
from app.repositories.interfaces.vehicle_interface import VehicleInterface
from app.repositories.interfaces.vehicle_listing_interface import (
    VehicleListingInterface,
)
from app.schemas.vehicle_listing import ListingFilterParams, ListingPatchRequest


class VehicleListingService:
    def __init__(
        self,
        session: AsyncSession,
        vehicle_listing_repository: VehicleListingInterface,
        vehicle_repository: VehicleInterface,
        user_repository: UserInterface | None = None,
    ):
        self.session = session
        self.vehicle_listing_repository = vehicle_listing_repository
        self.vehicle_repository = vehicle_repository
        self.user_repository = user_repository

    async def get_listings(self, filters: ListingFilterParams) -> dict:
        async with self.session.begin():
            data = await self.vehicle_listing_repository.get_listings(filters)
            if self.user_repository:
                data["admin_contact_phone"] = await self.user_repository.get_active_admin_phone()
            return data

    async def get_listing_by_id(self, listing_id: int) -> VehicleListing:
        async with self.session.begin():
            listing = await self.vehicle_listing_repository.get_listing_by_id(listing_id)
            if not listing or (listing.vehicle and listing.vehicle.status == "deactivated"):
                raise NotFoundException("Listing not found.")
            if self.user_repository:
                listing.admin_contact_phone = await self.user_repository.get_active_admin_phone()
            return listing

    async def patch_listing(
        self, listing_id: int, patch_data: ListingPatchRequest, user: User
    ) -> VehicleListing:
        if user.role != "ADMIN":
            raise ForbiddenException("Only administrators can update listings.")

        if patch_data.status == "SOLD":
            raise BadRequestException(
                "Cannot manually set status to 'SOLD'. Listings automatically transition to 'SOLD' when a resale transaction is completed."
            )

        update_fields = patch_data.model_dump(exclude_unset=True)
        if not update_fields:
            raise BadRequestException("No fields provided for update.")

        async with self.session.begin():
            listing = await self.vehicle_listing_repository.get_listing_by_id(listing_id)
            if not listing:
                raise NotFoundException("Listing not found.")

            if listing.status == "SOLD":
                raise BadRequestException("Cannot modify a listing that has already been sold.")

            if listing.vehicle and listing.vehicle.status in ("deactivated", "rejected", "sold"):
                raise BadRequestException(
                    f"Cannot modify listing for a vehicle in '{listing.vehicle.status}' status."
                )

            updated = await self.vehicle_listing_repository.update_listing(
                listing_id=listing_id,
                status=patch_data.status,
                listed_price=patch_data.listed_price,
                description=patch_data.listing_description,
            )
            return updated
