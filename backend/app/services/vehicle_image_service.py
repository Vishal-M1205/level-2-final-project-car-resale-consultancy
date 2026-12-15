from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import (
    BadRequestException,
    ForbiddenException,
    NotFoundException,
)
from app.models.user import User
from app.models.vehicle_image import VehicleImage
from app.repositories.interfaces.vehicle_image_interface import VehicleImageInterface
from app.repositories.interfaces.vehicle_inspection_interface import (
    VehicleInspectionInterface,
)
from app.repositories.interfaces.vehicle_interface import VehicleInterface
from app.utilities.file_handler import (
    delete_file,
    save_vehicle_image_file,
    validate_image_file,
)


class VehicleImageService:
    def __init__(
        self,
        session: AsyncSession,
        vehicle_inspection_repository: VehicleInspectionInterface,
        vehicle_repository: VehicleInterface,
        vehicle_image_repository: VehicleImageInterface,
    ):
        self.session = session
        self.vehicle_inspection_repository = vehicle_inspection_repository
        self.vehicle_repository = vehicle_repository
        self.vehicle_image_repository = vehicle_image_repository

    async def upload_inspection_images(
        self,
        inspection_id: int,
        files: list[UploadFile],
        user: User,
    ) -> list[VehicleImage]:
        """
        Upload one or more car photos for a vehicle inspection.
        - Claiming consultant can upload only while the vehicle is in 'submitted' status.
        - Admin can upload at any time regardless of vehicle status.
        """
        if not files:
            raise BadRequestException("At least one image file is required.")

        for file in files:
            validate_image_file(file)

        saved_paths: list[str] = []
        try:
            async with self.session.begin():
                inspection = await self.vehicle_inspection_repository.get_inspection_by_id(
                    inspection_id
                )
                if not inspection:
                    raise NotFoundException("Inspection not found.")

                vehicle = await self.vehicle_repository.get_vehicle_by_id(inspection.vehicle_id)
                if not vehicle:
                    raise NotFoundException("Associated vehicle not found.")

                if user.role != "ADMIN":
                    if inspection.consultant_id != user.id:
                        raise ForbiddenException(
                            "Only the claiming consultant or an administrator can upload vehicle images."
                        )
                    if inspection.status == "CANCELLED":
                        raise BadRequestException(
                            "Cannot upload images for a cancelled inspection."
                        )
                    if vehicle.status != "submitted":
                        raise BadRequestException(
                            f"Consultants can only upload images while vehicle status is 'submitted' (current status: '{vehicle.status}')."
                        )

                uploaded_images: list[VehicleImage] = []
                for file in files:
                    saved_path = await save_vehicle_image_file(file, vehicle.id)
                    saved_paths.append(saved_path)
                    img = await self.vehicle_image_repository.add_vehicle_image(
                        vehicle_id=vehicle.id,
                        uploaded_by=user.id,
                        original_filename=file.filename or "vehicle_image.jpg",
                        image_url=saved_path,
                    )
                    uploaded_images.append(img)

                return uploaded_images
        except Exception:
            for path in saved_paths:
                delete_file(path)
            raise

    async def get_vehicle_images(self, vehicle_id: int) -> list[VehicleImage]:
        async with self.session.begin():
            vehicle = await self.vehicle_repository.get_vehicle_by_id(vehicle_id)
            if not vehicle:
                raise NotFoundException("Vehicle not found.")
            return await self.vehicle_image_repository.get_images_by_vehicle_id(vehicle_id)

    async def delete_vehicle_image(
        self,
        inspection_id: int,
        image_id: int,
        user: User,
    ) -> dict:
        file_to_delete: str | None = None
        async with self.session.begin():
            inspection = await self.vehicle_inspection_repository.get_inspection_by_id(
                inspection_id
            )
            if not inspection:
                raise NotFoundException("Inspection not found.")

            vehicle = await self.vehicle_repository.get_vehicle_by_id(inspection.vehicle_id)
            if not vehicle:
                raise NotFoundException("Associated vehicle not found.")

            if user.role != "ADMIN":
                if inspection.consultant_id != user.id:
                    raise ForbiddenException(
                        "Only the claiming consultant or an administrator can delete vehicle images."
                    )
                if vehicle.status != "submitted":
                    raise BadRequestException(
                        f"Consultants can only delete images while vehicle status is 'submitted' (current status: '{vehicle.status}')."
                    )

            image = await self.vehicle_image_repository.get_image_by_id(image_id)
            if not image or image.vehicle_id != vehicle.id:
                raise NotFoundException("Image not found for this vehicle.")

            file_to_delete = image.image_url
            await self.vehicle_image_repository.delete_image(image_id)

        if file_to_delete:
            delete_file(file_to_delete)

        return {
            "image_id": image_id,
            "vehicle_id": vehicle.id,
            "message": "Image deleted successfully.",
        }
