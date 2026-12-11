"""Administrator-managed batches; assessment ownership remains unchanged."""
from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from .auth import admin_uid
from .database import get_session
from .models import Batch, History

router = APIRouter(prefix="/admin")


class BatchInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    # Limit names to 80 printable characters; uniqueness ignores case.
    name: str = Field(min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if not value or any(ord(c) < 32 for c in value):
            raise ValueError("Enter a valid batch name.")
        return value


class BatchAssignment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    batch_id: UUID | None


def batch_json(batch):
    return {"id": batch.id, "name": batch.name}


def history_payload(record, session):
    """Always resolve the current admin-managed name; never trust client batch metadata."""
    payload = {k: v for k, v in record.payload.items() if k not in ("batchId", "batchName")}
    if record.batch_id:
        batch = session.get(Batch, record.batch_id)
        if batch:
            payload.update(batchId=batch.id, batchName=batch.name)
    return payload


def commit_batch(session):
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(409, "A batch with this name already exists.") from None


@router.get("/batches")
def list_batches(uid=Depends(admin_uid), s=Depends(get_session)):
    return [batch_json(b) for b in s.scalars(select(Batch).order_by(Batch.name_key, Batch.id)).all()]


@router.post("/batches", status_code=201)
def create_batch(body: BatchInput, uid=Depends(admin_uid), s=Depends(get_session)):
    batch = Batch(id=str(uuid4()), name=body.name, name_key=body.name.casefold())
    s.add(batch)
    commit_batch(s)
    return batch_json(batch)


@router.put("/batches/{batch_id}")
def edit_batch(batch_id: UUID, body: BatchInput, uid=Depends(admin_uid), s=Depends(get_session)):
    batch = s.scalar(select(Batch).where(Batch.id == str(batch_id)).with_for_update())
    if batch is None:
        raise HTTPException(404, "Batch not found.")
    batch.name, batch.name_key = body.name, body.name.casefold()
    commit_batch(s)
    return batch_json(batch)


@router.delete("/batches/{batch_id}")
def delete_batch(batch_id: UUID, uid=Depends(admin_uid), s=Depends(get_session)):
    batch = s.scalar(select(Batch).where(Batch.id == str(batch_id)).with_for_update())
    if batch is None:
        raise HTTPException(404, "Batch not found.")
    # Detach all records, including soft-deleted ones, without deleting assessments.
    s.execute(update(History).where(History.batch_id == batch.id).values(batch_id=None))
    s.delete(batch)
    s.commit()
    return {"status": "deleted"}


@router.put("/history/{owner_uid}/{record_id}/batch")
def assign_batch(owner_uid: str, record_id: UUID, body: BatchAssignment,
                 uid=Depends(admin_uid), s=Depends(get_session)):
    # Lock batch before history to serialize assignment against batch deletion.
    batch = None
    if body.batch_id:
        batch = s.scalar(select(Batch).where(Batch.id == str(body.batch_id)).with_for_update())
        if batch is None:
            raise HTTPException(404, "Batch not found.")
    record = s.scalar(select(History).where(History.user_uid == owner_uid,
        History.id == str(record_id)).with_for_update())
    if record is None or record.deleted:
        raise HTTPException(404, "Record not found.")
    record.batch_id = batch.id if batch else None
    s.commit()
    return history_payload(record, s)
