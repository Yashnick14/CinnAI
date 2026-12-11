import importlib.util
from datetime import timedelta
from uuid import uuid4
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, inspect
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from alembic.migration import MigrationContext
from alembic.operations import Operations
from app.cloud import auth
from app.cloud.routes import router
from app.cloud.database import get_session, Base
from app.cloud.models import Device, Reading, Ownership, User, History, now


@pytest.fixture
def cloud(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    # Execute the actual versioned migration, not create_all.
    spec = importlib.util.spec_from_file_location(
        "cloud_migration", "migrations/versions/0001_cloud.py"
    )
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    undo_spec = importlib.util.spec_from_file_location("undo_migration", "migrations/versions/0004_history_undo.py")
    undo_migration = importlib.util.module_from_spec(undo_spec)
    undo_spec.loader.exec_module(undo_migration)
    batch_spec = importlib.util.spec_from_file_location("batch_migration", "migrations/versions/0005_managed_batches.py")
    batch_migration = importlib.util.module_from_spec(batch_spec)
    batch_spec.loader.exec_module(batch_migration)
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            migration.upgrade()
            undo_migration.upgrade()
            batch_migration.upgrade()
    app = FastAPI()
    app.include_router(router)

    def db():
        with Session(engine, expire_on_commit=False) as session:
            yield session

    app.dependency_overrides[get_session] = db

    def verify(token):
        if token not in ["alice", "bob"]:
            raise ValueError("invalid/expired")
        return token

    monkeypatch.setattr(auth, "verify_firebase", verify)
    with Session(engine) as s:
        s.add(Device(id="probe", name="Probe", credential_hash=auth.digest("secret")))
        s.commit()
    yield TestClient(app), engine
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            batch_migration.downgrade()
            undo_migration.downgrade()
            migration.downgrade()
        assert not inspect(connection).get_table_names()


def headers(token):
    return {"Authorization": "Bearer " + token}


def pair(client, user="alice"):
    code = client.post(
        "/cloud/device/pair-code", headers=headers("probe.secret")
    ).json()["code"]
    return client.post(
        "/cloud/devices/pair", headers=headers(user), json={"code": code}
    )


def test_authorization_and_disabled():
    app = FastAPI()
    app.include_router(router)
    c = TestClient(app)
    assert c.get("/cloud/history").status_code == 401
    assert c.post("/cloud/telemetry", json={}).status_code == 503


def test_migration_pair_ownership_and_replay(cloud):
    c, engine = cloud
    assert c.get("/cloud/history", headers=headers("forged")).status_code == 401
    assert pair(c).status_code == 200
    assert len(c.get("/cloud/devices", headers=headers("alice")).json()) == 1
    assert c.get("/cloud/devices", headers=headers("bob")).json() == []
    assert (
        c.get("/cloud/devices/probe/latest", headers=headers("bob")).status_code == 404
    )
    assert (
        c.post("/cloud/devices/probe/revoke", headers=headers("bob")).status_code == 404
    )
    assert (
        c.post("/cloud/device/pair-code", headers=headers("probe.secret")).status_code
        == 409
    )


@pytest.mark.parametrize(
    "adc,status",
    [
        (1711, "PASS_PROVISIONAL"),
        (2849, "PASS_PROVISIONAL"),
        (2850, "UNTOUCHED"),
        (4095, "UNTOUCHED"),
        (1710, "FAIL_PROVISIONAL"),
    ],
)
def test_telemetry_roundtrip_and_idempotency(cloud, adc, status):
    c, engine = cloud
    pair(c)
    body = {"device_id": "probe", "event_id": "boot_1", "adc": adc}
    r = c.post("/cloud/telemetry", headers=headers("probe.secret"), json=body)
    assert r.status_code == 200
    assert r.json()["status"] == status and r.json()["percentage"] is None
    assert (
        c.post("/cloud/telemetry", headers=headers("probe.secret"), json=body).json()[
            "received_at"
        ]
        == r.json()["received_at"]
    )
    latest = c.get("/cloud/devices/probe/latest", headers=headers("alice"))
    assert latest.json()["reading"]["adc"] == adc
    assert latest.headers["cache-control"] == "no-store"
    assert (
        c.post(
            "/cloud/telemetry",
            headers=headers("probe.secret"),
            json={**body, "event_id": "boot_2"},
        ).status_code
        == 429
    )
    with Session(engine) as s:
        assert len(s.scalars(select(Reading)).all()) == 1


@pytest.mark.parametrize("adc", [-1, 4096, 1.5, "2910", True])
def test_invalid_adc(cloud, adc):
    c, _ = cloud
    assert (
        c.post(
            "/cloud/telemetry",
            headers=headers("probe.secret"),
            json={"device_id": "probe", "event_id": "1", "adc": adc},
        ).status_code
        == 422
    )


def test_missing_stale_revoke_rotation(cloud):
    c, engine = cloud
    pair(c)
    assert (
        c.get("/cloud/devices/probe/latest", headers=headers("alice")).json()["reading"]
        is None
    )
    with Session(engine) as s:
        s.get(Ownership, "probe").paired_at = now() - timedelta(minutes=5)
        s.add(
            Reading(
                id=str(uuid4()),
                device_id="probe",
                event_id="old",
                adc=2910,
                received_at=now() - timedelta(seconds=31),
            )
        )
        s.commit()
    assert c.get("/cloud/devices/probe/latest", headers=headers("alice")).json()[
        "reading"
    ]["stale"]
    assert (
        c.post("/cloud/devices/probe/revoke", headers=headers("alice")).status_code
        == 200
    )
    body = {"device_id": "probe", "event_id": "2", "adc": 2910}
    assert (
        c.post(
            "/cloud/telemetry", headers=headers("probe.secret"), json=body
        ).status_code
        == 401
    )
    with Session(engine) as s:
        d = s.get(Device, "probe")
        d.credential_hash = auth.digest("rotated")
        d.revoked = False
        s.commit()
    assert (
        c.post(
            "/cloud/telemetry", headers=headers("probe.secret"), json=body
        ).status_code
        == 401
    )
    assert (
        c.post(
            "/cloud/telemetry", headers=headers("probe.rotated"), json=body
        ).status_code
        == 200
    )


def test_bad_device_credentials_id_and_expired_pair(cloud):
    c, engine = cloud
    assert (
        c.post("/cloud/device/pair-code", headers=headers("probe.wrong")).status_code
        == 401
    )
    body = {"device_id": "other", "event_id": "1", "adc": 2910}
    assert (
        c.post(
            "/cloud/telemetry", headers=headers("probe.secret"), json=body
        ).status_code
        == 403
    )
    code = c.post("/cloud/device/pair-code", headers=headers("probe.secret")).json()[
        "code"
    ]
    with Session(engine) as s:
        s.get(Device, "probe").pair_expires_at = now() - timedelta(seconds=1)
        s.commit()
    assert (
        c.post(
            "/cloud/devices/pair", headers=headers("alice"), json={"code": code}
        ).status_code
        == 400
    )


def test_history_isolation_idempotent_delete_and_local_photo_strip(cloud):
    c, _ = cloud
    record = {"id": str(uuid4()), "finalGrade": "M4", "imageUri": "file:///private.jpg"}
    assert (
        c.post(
            "/cloud/history", headers=headers("alice"), json={"record": record}
        ).status_code
        == 200
    )
    assert c.get("/cloud/history", headers=headers("bob")).json() == []
    data = c.get("/cloud/history", headers=headers("alice")).json()
    assert len(data) == 1 and "imageUri" not in data[0]
    c.post(
        "/cloud/history",
        headers=headers("alice"),
        json={"record": {**record, "finalGrade": "H2"}},
    )
    assert (
        c.get("/cloud/history", headers=headers("alice")).json()[0]["finalGrade"]
        == "M4"
    )
    c.post(f"/cloud/history/{record['id']}/delete", headers=headers("bob"))
    assert (
        c.get("/cloud/history", headers=headers("alice")).json()[0]["finalGrade"]
        == "M4"
    )
    c.post(f"/cloud/history/{record['id']}/delete", headers=headers("alice"))
    assert c.get("/cloud/history", headers=headers("alice")).json() == [
        {"id": record["id"], "_deleted": True}
    ]


def test_tls_configuration_rejects_unverified_connection(monkeypatch):
    from app.cloud.database import sessions

    sessions.cache_clear()
    monkeypatch.setenv(
        "CLOUD_DATABASE_URL", "postgresql+psycopg://x:y@localhost/db?sslmode=require"
    )
    with pytest.raises(RuntimeError, match="verify-full"):
        sessions()


def test_new_owner_cannot_read_previous_owners_telemetry(cloud):
    c, engine = cloud
    pair(c)
    c.post(
        "/cloud/telemetry",
        headers=headers("probe.secret"),
        json={"device_id": "probe", "event_id": "1", "adc": 2910},
    )
    c.post("/cloud/devices/probe/unpair", headers=headers("alice"))
    with Session(engine) as s:
        s.get(Device, "probe").last_pair_at = now() - timedelta(minutes=2)
        s.commit()
    assert pair(c, "bob").status_code == 200
    assert (
        c.get("/cloud/devices/probe/latest", headers=headers("bob")).json()["reading"]
        is None
    )
    assert (
        c.get("/cloud/devices/probe/latest", headers=headers("alice")).status_code
        == 404
    )


def test_postgresql_ddl_compiles_with_constraints():
    from sqlalchemy.schema import CreateTable
    from sqlalchemy.dialects.postgresql import dialect

    for table in Base.metadata.sorted_tables:
        assert "CREATE TABLE" in str(CreateTable(table).compile(dialect=dialect()))


def test_real_postgresql_migration_crud_if_configured(monkeypatch):
    import os
    from sqlalchemy import text

    url = os.getenv("TEST_CLOUD_DATABASE_URL")
    if not url:
        pytest.skip(
            "Set TEST_CLOUD_DATABASE_URL for an isolated local PostgreSQL test service"
        )
    engine = create_engine(url)
    schema = "cinnai_test_" + uuid4().hex
    spec = importlib.util.spec_from_file_location(
        "pg_migration", "migrations/versions/0001_cloud.py"
    )
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    undo_spec = importlib.util.spec_from_file_location("undo_migration", "migrations/versions/0004_history_undo.py")
    undo_migration = importlib.util.module_from_spec(undo_spec)
    undo_spec.loader.exec_module(undo_migration)
    batch_spec = importlib.util.spec_from_file_location("batch_migration", "migrations/versions/0005_managed_batches.py")
    batch_migration = importlib.util.module_from_spec(batch_spec)
    batch_spec.loader.exec_module(batch_migration)
    with engine.connect() as connection:
        try:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))
            connection.execute(text(f'SET search_path TO "{schema}"'))
            connection.commit()
            with Operations.context(MigrationContext.configure(connection)):
                migration.upgrade()
                undo_migration.upgrade()
                batch_migration.upgrade()
            connection.commit()
            with Session(bind=connection) as s:
                d = Device(
                    id="pg-probe", name="probe", credential_hash=auth.digest("test")
                )
                s.add(d)
                s.flush()
                s.add(
                    Reading(
                        id=str(uuid4()),
                        device_id=d.id,
                        event_id="1",
                        adc=2842,
                        received_at=now(),
                    )
                )
                s.commit()
                assert s.scalar(select(Reading.adc)) == 2842
                # Exercise PostgreSQL JSON, composite owner keys and persisted updates.
                s.add_all([User(uid="pg-alice"), User(uid="pg-bob")])
                s.flush()
                record_id = str(uuid4())
                s.add(
                    History(
                        user_uid="pg-alice", id=record_id, payload={"finalGrade": "M4"}
                    )
                )
                s.add(
                    History(
                        user_uid="pg-bob", id=record_id, payload={"finalGrade": "H1"}
                    )
                )
                s.commit()
                s.expire_all()
                alice = s.get(History, ("pg-alice", record_id))
                assert alice.payload["finalGrade"] == "M4"
                assert (
                    s.get(History, ("pg-bob", record_id)).payload["finalGrade"] == "H1"
                )
                alice.deleted = True
                s.commit()
                s.expire_all()
                assert s.get(History, ("pg-alice", record_id)).deleted
                assert not s.get(History, ("pg-bob", record_id)).deleted
                s.delete(s.get(History, ("pg-alice", record_id)))
                s.commit()
                assert s.get(History, ("pg-alice", record_id)) is None
                assert s.get(History, ("pg-bob", record_id)) is not None
            with Operations.context(MigrationContext.configure(connection)):
                batch_migration.downgrade()
                undo_migration.downgrade()
                migration.downgrade()
            connection.commit()
            assert inspect(connection).get_table_names(schema=schema) == []
        finally:
            connection.rollback()
            connection.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
            connection.commit()
    engine.dispose()


def test_cloud_json_body_limit():
    from app.cloud.limits import CloudBodyLimit

    app = FastAPI()
    app.add_middleware(CloudBodyLimit)
    app.include_router(router)
    assert (
        TestClient(app).post("/cloud/history", content=b"x" * 131073).status_code == 413
    )


def test_graders_cannot_assign_batch_metadata(cloud):
    c, _ = cloud
    for batch in ["B1", "a" * 81, 42]:
        response = c.post("/cloud/history", headers=headers("alice"), json={"record": {"id": str(uuid4()), "batchId": batch}})
        assert response.status_code == 422
    assert c.post("/cloud/history", headers=headers("alice"), json={"record": {"id": str(uuid4())}}).status_code == 200


def test_undo_owner_scope_expiry_and_idempotency(cloud, monkeypatch):
    from app.cloud import routes
    c, engine = cloud
    start = now()
    monkeypatch.setattr(routes, "now", lambda: start)
    record_id = str(uuid4())
    record = {"id": record_id, "finalGrade": "M4"}
    c.post("/cloud/history", headers=headers("alice"), json={"record": record})
    delete = f"/cloud/history/{record_id}/delete"
    restore = f"/cloud/history/{record_id}/restore"
    assert c.post(delete, headers=headers("alice")).status_code == 200
    assert c.get("/cloud/history", headers=headers("alice")).json() == [{"id": record_id, "_deleted": True}]
    assert c.post(restore, headers=headers("bob")).status_code == 404
    monkeypatch.setattr(routes, "now", lambda: start + timedelta(seconds=9))
    assert c.post(restore, headers=headers("alice")).json() == record
    assert c.post(restore, headers=headers("alice")).json() == record
    assert c.post(delete, headers=headers("alice")).status_code == 200
    # Repeated deletion does not restart the original undo deadline.
    monkeypatch.setattr(routes, "now", lambda: start + timedelta(seconds=18))
    c.post(delete, headers=headers("alice"))
    monkeypatch.setattr(routes, "now", lambda: start + timedelta(seconds=19))
    assert c.post(restore, headers=headers("alice")).status_code == 409
    with Session(engine) as session:
        assert session.get(History, ("alice", record_id)).deleted
    missing = str(uuid4())
    c.post(f"/cloud/history/{missing}/delete", headers=headers("alice"))
    assert c.post(f"/cloud/history/{missing}/restore", headers=headers("alice")).status_code == 404
