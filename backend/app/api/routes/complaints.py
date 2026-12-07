from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, get_db
from app.core.enums import ComplaintStatus, Priority, ServiceType
from app.core.errors import AppError
from app.models.user import User
from app.schemas.complaint import (
    AssignmentResponseIn,
    ComplaintAssignIn,
    ComplaintCategoryOut,
    ComplaintCreateIn,
    ComplaintListOut,
    ComplaintOut,
    ComplaintStatusUpdateIn,
    ComplaintSummaryOut,
)
from app.services import complaint_service


router = APIRouter(prefix="/complaints", tags=["complaints"])

MAX_REPORT_IMAGES = 5


async def _read_uploads(files: list[UploadFile], *, limit: int = MAX_REPORT_IMAGES) -> list[dict]:
    if not files:
        return []
    real_files = [item for item in files if item is not None and item.filename]
    if len(real_files) > limit:
        raise AppError(400, f"A maximum of {limit} images can be uploaded at once.")

    payloads: list[dict] = []
    for item in real_files:
        data = await item.read()
        if not data:
            continue
        payloads.append(
            {
                "data": data,
                "filename": item.filename or "upload.jpg",
                "content_type": item.content_type,
            }
        )
    return payloads


# Static routes must be declared before /{complaint_id} so they are matched first.
@router.get("/summary", response_model=ComplaintSummaryOut, summary="Complaint counters for the current user")
def complaint_summary(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return complaint_service.complaint_summary(db, user)


@router.get(
    "/categories",
    response_model=list[ComplaintCategoryOut],
    summary="Active complaint categories, optionally filtered by service type",
)
def list_categories(
    service_type: ServiceType | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> list[dict]:
    return complaint_service.list_categories(
        db, service_type.value if service_type else None
    )


@router.get("/my", response_model=ComplaintListOut, summary="Complaints visible to the current user")
def my_complaints(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
) -> dict:
    return complaint_service.list_complaints(
        db, user, page=page, size=size, sort="recent"
    )


@router.post(
    "",
    response_model=ComplaintOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a civic complaint with optional photographs",
)
async def create_complaint(
    service_type: ServiceType = Form(...),
    title: str = Form(...),
    description: str = Form(...),
    issue_type: str | None = Form(default=None),
    address: str | None = Form(default=None),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    files: list[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    payload = ComplaintCreateIn(
        service_type=service_type,
        issue_type=issue_type,
        title=title,
        description=description,
        address=address,
        latitude=latitude,
        longitude=longitude,
    )
    images = await _read_uploads(files)
    return complaint_service.create_complaint(db, user, payload, images)


@router.get("", response_model=ComplaintListOut, summary="Search and filter complaints")
def list_complaints(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
    service_type: ServiceType | None = Query(default=None),
    status_filter: list[ComplaintStatus] | None = Query(default=None, alias="status"),
    priority: Priority | None = Query(default=None),
    department_id: int | None = Query(default=None, ge=1),
    ward_id: int | None = Query(default=None, ge=1),
    assigned_officer_id: int | None = Query(default=None, ge=1),
    search: str | None = Query(default=None, max_length=120),
    overdue: bool | None = Query(default=None),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    sort: str = Query(default="priority", pattern="^(priority|recent|oldest|sla)$"),
) -> dict:
    return complaint_service.list_complaints(
        db,
        user,
        service_type=service_type.value if service_type else None,
        statuses=[item.value for item in status_filter] if status_filter else None,
        priority=priority.value if priority else None,
        department_id=department_id,
        ward_id=ward_id,
        assigned_officer_id=assigned_officer_id,
        search=search,
        overdue=overdue,
        page=page,
        size=size,
        sort=sort,
    )


@router.get("/{complaint_id}", response_model=ComplaintOut, summary="Complaint detail with timeline")
def get_complaint(
    complaint_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return complaint_service.get_complaint(db, user, complaint_id)


@router.get(
    "/{complaint_id}/images/{image_id}",
    summary="Fetch a stored complaint or evidence image",
)
def get_complaint_image(
    complaint_id: int,
    image_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> FileResponse:
    path, content_type = complaint_service.get_image_file(
        db, user, complaint_id, image_id
    )
    return FileResponse(path, media_type=content_type)


@router.post(
    "/{complaint_id}/images",
    response_model=ComplaintOut,
    summary="Attach additional report photographs",
)
async def add_complaint_images(
    complaint_id: int,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    images = await _read_uploads(files)
    if not images:
        raise AppError(400, "At least one image is required.")
    return complaint_service.add_report_images(db, user, complaint_id, images)


@router.patch(
    "/{complaint_id}/status",
    response_model=ComplaintOut,
    summary="Advance a complaint through the shared workflow",
)
def update_complaint_status(
    complaint_id: int,
    payload: ComplaintStatusUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return complaint_service.update_status(db, user, complaint_id, payload)


@router.post(
    "/{complaint_id}/assign",
    response_model=ComplaintOut,
    summary="Assign a complaint to an officer (admin only)",
)
def assign_complaint(
    complaint_id: int,
    payload: ComplaintAssignIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return complaint_service.assign_complaint(db, user, complaint_id, payload)


@router.post(
    "/{complaint_id}/assignment-response",
    response_model=ComplaintOut,
    summary="Officer accepts or rejects an assignment",
)
def respond_to_assignment(
    complaint_id: int,
    payload: AssignmentResponseIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return complaint_service.respond_to_assignment(
        db, user, complaint_id, accept=payload.accept, reason=payload.reason
    )


@router.post(
    "/{complaint_id}/evidence",
    response_model=ComplaintOut,
    summary="Upload completion evidence and move to verification",
)
async def add_completion_evidence(
    complaint_id: int,
    file: UploadFile = File(...),
    description: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    images = await _read_uploads([file], limit=1)
    if not images:
        raise AppError(400, "A completion image is required.")
    return complaint_service.add_evidence(
        db, user, complaint_id, images[0], description=description
    )
