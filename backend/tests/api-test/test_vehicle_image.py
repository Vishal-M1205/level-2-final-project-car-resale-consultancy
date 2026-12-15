import io
import shutil
from pathlib import Path

import pytest
from PIL import Image

from tests.conftest import create_db_inspection, create_db_vehicle


@pytest.fixture(autouse=True)
def cleanup_uploads():
    yield
    upload_path = Path("uploads")
    if upload_path.exists():
        shutil.rmtree(upload_path, ignore_errors=True)


def create_dummy_png(name: str = "car_front.png"):
    buf = io.BytesIO()
    Image.new("RGB", (1, 1), color="blue").save(buf, format="PNG")
    buf.seek(0)
    return (name, buf, "image/png")


def test_consultant_upload_image_submitted_vehicle_success(
    client, customer_user, consultant_user, consultant_headers
):
    v = create_db_vehicle(seller_id=customer_user["id"], status="submitted")
    insp = create_db_inspection(
        vehicle_id=v["id"], consultant_id=consultant_user["id"], status="PENDING"
    )

    res = client.post(
        f"/api/vehicle-inspections/{insp['id']}/images",
        headers=consultant_headers,
        files=[("files", create_dummy_png("front.png")), ("files", create_dummy_png("rear.png"))],
    )
    assert res.status_code == 201
    data = res.json()
    assert len(data) == 2
    assert data[0]["vehicle_id"] == v["id"]
    assert data[0]["image_url"].startswith(f"/uploads/vehicles/{v['id']}/images/")

    # Verify image appears on GET /api/vehicles/{id}/images
    list_res = client.get(f"/api/vehicles/{v['id']}/images", headers=consultant_headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 2


def test_consultant_upload_image_non_submitted_rejected(
    client, customer_user, consultant_user, consultant_headers
):
    v = create_db_vehicle(seller_id=customer_user["id"], status="approved")
    insp = create_db_inspection(
        vehicle_id=v["id"], consultant_id=consultant_user["id"], status="COMPLETED"
    )

    res = client.post(
        f"/api/vehicle-inspections/{insp['id']}/images",
        headers=consultant_headers,
        files=[("files", create_dummy_png())],
    )
    assert res.status_code == 400
    assert "submitted" in res.json()["detail"].lower()


def test_admin_upload_image_anytime_success(
    client, customer_user, consultant_user, admin_headers
):
    v = create_db_vehicle(seller_id=customer_user["id"], status="approved")
    insp = create_db_inspection(
        vehicle_id=v["id"], consultant_id=consultant_user["id"], status="COMPLETED"
    )

    res = client.post(
        f"/api/vehicle-inspections/{insp['id']}/images",
        headers=admin_headers,
        files=[("files", create_dummy_png("admin_photo.png"))],
    )
    assert res.status_code == 201
    assert res.json()[0]["original_filename"] == "admin_photo.png"


def test_upload_invalid_image_rejected(
    client, customer_user, consultant_user, consultant_headers
):
    v = create_db_vehicle(seller_id=customer_user["id"], status="submitted")
    insp = create_db_inspection(
        vehicle_id=v["id"], consultant_id=consultant_user["id"], status="PENDING"
    )

    res = client.post(
        f"/api/vehicle-inspections/{insp['id']}/images",
        headers=consultant_headers,
        files=[("files", ("fake.png", io.BytesIO(b"not-a-png"), "image/png"))],
    )
    assert res.status_code == 400
    assert "invalid image" in res.json()["detail"].lower()


def test_delete_inspection_image_success(
    client, customer_user, consultant_user, consultant_headers
):
    v = create_db_vehicle(seller_id=customer_user["id"], status="submitted")
    insp = create_db_inspection(
        vehicle_id=v["id"], consultant_id=consultant_user["id"], status="PENDING"
    )

    up_res = client.post(
        f"/api/vehicle-inspections/{insp['id']}/images",
        headers=consultant_headers,
        files=[("files", create_dummy_png())],
    )
    img_id = up_res.json()[0]["id"]

    del_res = client.delete(
        f"/api/vehicle-inspections/{insp['id']}/images/{img_id}",
        headers=consultant_headers,
    )
    assert del_res.status_code == 200
    assert del_res.json()["image_id"] == img_id
