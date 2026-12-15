from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class VehicleImageResponse(BaseModel):
    id: int = Field(description="Unique image identifier", examples=[1])
    vehicle_id: int = Field(description="Associated vehicle identifier", examples=[1])
    uploaded_by: int | None = Field(
        default=None, description="User ID who uploaded the image", examples=[2]
    )
    original_filename: str = Field(
        description="Original uploaded image filename", examples=["front_view.jpg"]
    )
    image_url: str = Field(
        description="Public path to access the image",
        examples=["/uploads/vehicles/1/images/abc.jpg"],
    )
    uploaded_at: datetime = Field(description="Timestamp when image was uploaded")

    model_config = ConfigDict(from_attributes=True)


class VehicleImageDeleteResponse(BaseModel):
    image_id: int = Field(description="Deleted image identifier", examples=[1])
    vehicle_id: int = Field(description="Associated vehicle identifier", examples=[1])
    message: str = Field(description="Outcome message", examples=["Image deleted successfully."])
