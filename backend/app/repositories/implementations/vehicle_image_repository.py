from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.vehicle_image import VehicleImage
from app.repositories.interfaces.vehicle_image_interface import VehicleImageInterface


class VehicleImageRepository(VehicleImageInterface):
    def __init__(self, session: AsyncSession):
        self.session = session

    async def add_vehicle_image(
        self,
        vehicle_id: int,
        uploaded_by: int,
        original_filename: str,
        image_url: str,
    ) -> VehicleImage:
        image = VehicleImage(
            vehicle_id=vehicle_id,
            uploaded_by=uploaded_by,
            original_filename=original_filename,
            image_url=image_url,
        )
        self.session.add(image)
        await self.session.flush()
        await self.session.refresh(image)
        return image

    async def get_images_by_vehicle_id(self, vehicle_id: int) -> list[VehicleImage]:
        stmnt = (
            select(VehicleImage)
            .where(VehicleImage.vehicle_id == vehicle_id)
            .order_by(VehicleImage.uploaded_at.asc())
        )
        result = await self.session.execute(stmnt)
        return list(result.scalars().all())

    async def get_image_by_id(self, image_id: int) -> VehicleImage | None:
        return await self.session.get(VehicleImage, image_id)

    async def delete_image(self, image_id: int) -> bool:
        image = await self.get_image_by_id(image_id)
        if not image:
            return False
        await self.session.delete(image)
        await self.session.flush()
        return True
