"""Cache public interface translations without storing user data."""
from alembic import op
import sqlalchemy as sa

revision = "0006_ui_translations"
down_revision = "0005_managed_batches"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "cloud_ui_translations",
        sa.Column("language", sa.String(2), primary_key=True),
        sa.Column("messages", sa.JSON(), nullable=False),
    )
    if op.get_bind().dialect.name == "postgresql":
        op.execute("""DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cinnai_runtime') THEN
            GRANT SELECT, INSERT, UPDATE ON cloud_ui_translations TO cinnai_runtime;
          END IF;
        END $$;""")


def downgrade():
    op.drop_table("cloud_ui_translations")
