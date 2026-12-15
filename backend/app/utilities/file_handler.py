import os
import uuid
from io import BytesIO
from pathlib import Path

import aiofiles
from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError

from app.exceptions import BadRequestException

UPLOAD_DIR = Path("uploads") / "vehicles"
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB
ALLOWED_IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png", ".webp")
ALLOWED_IMAGE_CONTENT_TYPES = ("image/jpeg", "image/png", "image/webp")


def validate_pdf_file(file: UploadFile) -> None:
    """
    Validate that the uploaded file is a non-empty PDF and within the size limit.
    """
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise BadRequestException("Only PDF documents are allowed.")

    if file.content_type != "application/pdf":
        raise BadRequestException("Invalid content type,Expected application/pdf.")

    if file.size is None or file.size <= 0:
        raise BadRequestException("Uploaded file is empty.")

    if file.size > MAX_FILE_SIZE:
        raise BadRequestException("File size exceeds the maximum allowed limit of 5MB.")


async def save_vehicle_document_file(file: UploadFile, vehicle_id: int) -> str:
    """
    Validate and save the uploaded vehicle document, returns the relative path
    """
    validate_pdf_file(file)

    content = await file.read()
    if not content.startswith(b"%PDF-"):
        raise BadRequestException("Invalid PDF file content.")

    target_directory = UPLOAD_DIR / str(vehicle_id)
    target_directory.mkdir(parents=True, exist_ok=True)

    unique_filename = f"{uuid.uuid4()}.pdf"
    file_path = target_directory / unique_filename

    async with aiofiles.open(file_path, "wb") as out_file:
        await out_file.write(content)

    return str(file_path).replace("\\", "/")


def delete_file(file_path: str) -> bool:
    """
    Utility function to safely delete a file from the filesystem.
    """
    try:
        normalized = file_path.lstrip("/")
        path = Path(normalized)
        if path.is_file():
            os.remove(path)
            return True
        return False
    except OSError:
        return False


def validate_image_file(file: UploadFile) -> str:
    """Validate that the uploaded file is a non-empty JPEG, PNG, or WEBP image within 5MB."""
    filename = (file.filename or "").lower()
    ext = next((e for e in ALLOWED_IMAGE_EXTENSIONS if filename.endswith(e)), None)
    if not ext:
        raise BadRequestException("Only JPG, JPEG, PNG, or WEBP images are allowed.")

    if file.content_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise BadRequestException("Invalid image content type.")

    if file.size is None or file.size <= 0:
        raise BadRequestException("Uploaded image file is empty.")

    if file.size > MAX_FILE_SIZE:
        raise BadRequestException(
            "Image size exceeds the maximum allowed limit of 5MB."
        )

    return ext


def is_valid_image(content: bytes) -> bool:
    """Uses PIL package to verify the image, prevents corrupted, malicious image files."""

    try:
        image = BytesIO(content)
        with Image.open(image) as img:
            img.verify()
        return True
    except (UnidentifiedImageError, OSError, ValueError):
        return False


async def save_vehicle_image_file(file: UploadFile, vehicle_id: int) -> str:
    """Validate and save uploaded vehicle image, returning the public /uploads/... path."""
    ext = validate_image_file(file)
    content = await file.read()
    if not is_valid_image(content):
        raise BadRequestException("Invalid image file content.")

    target_directory = UPLOAD_DIR / str(vehicle_id) / "images"
    target_directory.mkdir(parents=True, exist_ok=True)

    unique_filename = f"{uuid.uuid4()}{ext}"
    file_path = target_directory / unique_filename

    async with aiofiles.open(file_path, "wb") as out_file:
        await out_file.write(content)

    return "/" + str(file_path).replace("\\", "/")
