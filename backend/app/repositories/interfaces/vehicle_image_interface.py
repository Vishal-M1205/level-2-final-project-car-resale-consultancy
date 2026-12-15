from abc import ABC, abstractmethod

from app.models.vehicle_image import VehicleImage


class VehicleImageInterface(ABC):
    @abstractmethod
    async def add_vehicle_image(
        self,
        vehicle_id: int,
        uploaded_by: int,
        original_filename: str,
        image_url: str,
    ) -> VehicleImage:
        pass

    @abstractmethod
    async def get_images_by_vehicle_id(self, vehicle_id: int) -> list[VehicleImage]:
        pass

    @abstractmethod
    async def get_image_by_id(self, image_id: int) -> VehicleImage | None:
        pass

    @abstractmethod
    async def delete_image(self, image_id: int) -> bool:
        pass
