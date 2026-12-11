"""Create admin-managed batches and migrate existing free-text batch labels."""
from uuid import uuid4
from alembic import op
import sqlalchemy as sa

revision = "0005_managed_batches"
down_revision = "0004_history_undo"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("cloud_batches",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("name_key", sa.String(240), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))
    with op.batch_alter_table("cloud_history") as table:
        table.add_column(sa.Column("batch_id", sa.String(36), nullable=True))
        table.create_foreign_key("fk_cloud_history_batch", "cloud_batches", ["batch_id"], ["id"], ondelete="SET NULL")
        table.create_index("ix_cloud_history_batch_id", ["batch_id"])
    connection = op.get_bind()
    history = sa.table("cloud_history", sa.column("user_uid", sa.String), sa.column("id", sa.String),
        sa.column("payload", sa.JSON), sa.column("batch_id", sa.String))
    batches = sa.table("cloud_batches", sa.column("id", sa.String), sa.column("name", sa.String), sa.column("name_key", sa.String))
    names = {}
    for row in connection.execute(sa.select(history.c.user_uid, history.c.id, history.c.payload)).mappings().all():
        payload = dict(row["payload"])
        label = payload.pop("batchId", None)
        payload.pop("batchName", None)
        batch_id = None
        if isinstance(label, str) and label.strip():
            label = label.strip()[:80]
            key = label.casefold()
            if key not in names:
                names[key] = str(uuid4())
                connection.execute(batches.insert().values(id=names[key], name=label, name_key=key))
            batch_id = names[key]
        connection.execute(history.update().where(history.c.user_uid == row["user_uid"], history.c.id == row["id"])
            .values(payload=payload, batch_id=batch_id))
    if connection.dialect.name == "postgresql":
        op.execute("""DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cinnai_runtime') THEN
            GRANT SELECT, INSERT, UPDATE, DELETE ON cloud_batches TO cinnai_runtime;
          END IF;
        END $$;""")


def downgrade():
    connection = op.get_bind()
    history = sa.table("cloud_history", sa.column("user_uid", sa.String), sa.column("id", sa.String),
        sa.column("payload", sa.JSON), sa.column("batch_id", sa.String))
    batches = sa.table("cloud_batches", sa.column("id", sa.String), sa.column("name", sa.String))
    names = dict(connection.execute(sa.select(batches.c.id, batches.c.name)).all())
    for row in connection.execute(sa.select(history)).mappings().all():
        payload = dict(row["payload"])
        if row["batch_id"] in names:
            payload["batchId"] = names[row["batch_id"]]
        connection.execute(history.update().where(history.c.user_uid == row["user_uid"], history.c.id == row["id"]).values(payload=payload))
    with op.batch_alter_table("cloud_history") as table:
        table.drop_index("ix_cloud_history_batch_id")
        table.drop_constraint("fk_cloud_history_batch", type_="foreignkey")
        table.drop_column("batch_id")
    op.drop_table("cloud_batches")
