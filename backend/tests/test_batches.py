"""Exercise batch permissions, lifecycle, record isolation and migration preservation."""
import importlib.util
from pathlib import Path
from uuid import uuid4
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, inspect
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from alembic.operations import Operations
from alembic.migration import MigrationContext
from app.cloud.database import Base, get_session
from app.cloud.models import Admin, User, History, Batch
from app.cloud.routes import router
from app.cloud import auth


@pytest.fixture
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as s:
        s.add_all([User(uid="admin"), User(uid="grader"), User(uid="other")]); s.flush()
        s.add(Admin(user_uid="admin")); s.commit()
    app = FastAPI(); app.include_router(router)
    def db():
        with Session(engine) as s: yield s
    app.dependency_overrides[get_session] = db
    def verify(token):
        if token not in ("admin", "grader", "other"): raise ValueError("invalid")
        return token
    monkeypatch.setattr(auth, "verify_firebase", verify)
    yield TestClient(app), engine
    engine.dispose()


def headers(who="admin"): return {"Authorization": "Bearer " + who}


def test_batch_permissions_and_lifecycle(client):
    c, engine = client
    rid = str(uuid4())
    for who in ("grader", "other"):
        assert c.post("/cloud/history", headers=headers(who), json={"record": {"id": rid, "finalGrade": "M4"}}).status_code == 200
    base = "/cloud/admin/batches"
    batch = c.post(base, headers=headers(), json={"name": "Batch 01"}).json()
    bid = batch["id"]
    assert c.get(base, headers=headers()).json() == [batch]
    for method, path, data in [("get", base, None), ("post", base, {"name": "B2"}),
        ("put", f"{base}/{bid}", {"name": "Renamed"}), ("delete", f"{base}/{bid}", None),
        ("put", f"/cloud/admin/history/grader/{rid}/batch", {"batch_id": bid})]:
        kwargs = {"json": data} if data is not None else {}
        assert c.request(method, path, headers=headers("grader"), **kwargs).status_code == 403
        assert c.request(method, path, **kwargs).status_code == 401
    assert c.post(base, headers=headers(), json={"name": " batch 01 "}).status_code == 409
    for name in ["", " ", "A" * 81, "bad\nname"]:
        assert c.post(base, headers=headers(), json={"name": name}).status_code == 422
    assignment = f"/cloud/admin/history/grader/{rid}/batch"
    assert c.put(assignment, headers=headers(), json={"batch_id": str(uuid4())}).status_code == 404
    record = c.put(assignment, headers=headers(), json={"batch_id": bid}).json()
    assert record["batchId"] == bid and record["batchName"] == "Batch 01"
    assert "batchId" not in c.get("/cloud/history", headers=headers("other")).json()[0]
    assert c.put(f"{base}/{bid}", headers=headers(), json={"name": "Renamed"}).status_code == 200
    assert c.get("/cloud/history", headers=headers("grader")).json()[0]["batchName"] == "Renamed"
    assert c.get("/cloud/admin/report-records", headers=headers()).json()[0]
    assert c.put(assignment, headers=headers(), json={"batch_id": None}).status_code == 200
    assert "batchId" not in c.get("/cloud/history", headers=headers("grader")).json()[0]
    c.put(assignment, headers=headers(), json={"batch_id": bid})
    assert c.delete(f"{base}/{bid}", headers=headers()).status_code == 200
    row = c.get("/cloud/history", headers=headers("grader")).json()[0]
    assert row == {"id": rid, "finalGrade": "M4"}
    assert c.get(base, headers=headers()).json() == []
    c.post(f"/cloud/history/{rid}/delete", headers=headers("grader"))
    assert c.put(assignment, headers=headers(), json={"batch_id": None}).status_code == 404


def test_client_cannot_spoof_assignment(client):
    c, _ = client
    for field in ("batchId", "batchName", "batch_id"):
        assert c.post("/cloud/history", headers=headers("grader"), json={"record": {"id": str(uuid4()), field: "B1"}}).status_code == 422


def test_migration_preserves_legacy_batches_and_assessments():
    import sqlalchemy as sa
    engine = create_engine("sqlite://")
    modules = []
    for name in ("0001_cloud", "0004_history_undo", "0005_managed_batches"):
        spec = importlib.util.spec_from_file_location(name, Path("migrations/versions") / f"{name}.py")
        module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); modules.append(module)
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            modules[0].upgrade(); modules[1].upgrade()
            connection.execute(sa.text("INSERT INTO cloud_users(uid, display_name, created_at) VALUES ('g', 'Grader', CURRENT_TIMESTAMP)"))
            table = sa.Table("cloud_history", sa.MetaData(), autoload_with=connection)
            for i, label in enumerate(("Batch A", "batch a", "")):
                connection.execute(table.insert().values(user_uid="g", id=str(i), payload={"id": str(i), "batchId": label, "finalGrade": "M4"}, deleted=False, provenance="client_saved_assessment", created_at=sa.func.now()))
            modules[2].upgrade()
            assert connection.execute(sa.text("SELECT count(*) FROM cloud_batches")).scalar_one() == 1
            assert connection.execute(sa.text("SELECT count(*) FROM cloud_history WHERE batch_id IS NOT NULL")).scalar_one() == 2
            assert connection.execute(sa.text("SELECT count(*) FROM cloud_history")).scalar_one() == 3
            modules[2].downgrade()
            assert "batch_id" not in {c["name"] for c in inspect(connection).get_columns("cloud_history")}
            rows = connection.execute(sa.select(table.c.payload)).scalars().all()
            assert rows[0]["batchId"] == "Batch A" and rows[0]["finalGrade"] == "M4"
    engine.dispose()
