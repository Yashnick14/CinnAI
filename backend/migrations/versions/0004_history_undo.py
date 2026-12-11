"""Record soft-deletion time for a server-enforced undo window."""
from alembic import op
import sqlalchemy as sa

revision = "0004_history_undo"
down_revision = "0003_report_settings"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("cloud_history", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    op.drop_column("cloud_history", "deleted_at")
