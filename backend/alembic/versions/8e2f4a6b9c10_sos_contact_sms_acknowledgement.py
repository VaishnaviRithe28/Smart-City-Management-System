"""add SOS contact SMS and acknowledgement tracking

Revision ID: 8e2f4a6b9c10
Revises: 7c1a2b3d4e5f
Create Date: 2026-12-08
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "8e2f4a6b9c10"
down_revision: Union[str, None] = "7c1a2b3d4e5f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "emergency_contacts",
        sa.Column("sms_consent", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "sos_events",
        sa.Column("contact_ack_deadline_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "sos_events",
        sa.Column("contact_escalated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_sos_events_contact_ack_deadline_at",
        "sos_events",
        ["contact_ack_deadline_at"],
    )
    op.create_table(
        "sos_contact_alerts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("event_id", sa.Integer(), nullable=False),
        sa.Column("contact_id", sa.Integer(), nullable=True),
        sa.Column("contact_name", sa.String(length=100), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("sms_status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("provider_request_id", sa.String(length=120), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("response", sa.String(length=20), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["event_id"], ["sos_events.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["contact_id"], ["emergency_contacts.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_sos_contact_alerts_id", "sos_contact_alerts", ["id"])
    op.create_index("ix_sos_contact_alerts_event_id", "sos_contact_alerts", ["event_id"])
    op.create_index("ix_sos_contact_alerts_contact_id", "sos_contact_alerts", ["contact_id"])
    op.create_index("ix_sos_contact_alerts_token_hash", "sos_contact_alerts", ["token_hash"], unique=True)
    op.create_index("ix_sos_contact_alerts_sms_status", "sos_contact_alerts", ["sms_status"])
    op.create_index("ix_sos_contact_alerts_provider_request_id", "sos_contact_alerts", ["provider_request_id"])


def downgrade() -> None:
    op.drop_index("ix_sos_contact_alerts_provider_request_id", table_name="sos_contact_alerts")
    op.drop_index("ix_sos_contact_alerts_sms_status", table_name="sos_contact_alerts")
    op.drop_index("ix_sos_contact_alerts_token_hash", table_name="sos_contact_alerts")
    op.drop_index("ix_sos_contact_alerts_contact_id", table_name="sos_contact_alerts")
    op.drop_index("ix_sos_contact_alerts_event_id", table_name="sos_contact_alerts")
    op.drop_index("ix_sos_contact_alerts_id", table_name="sos_contact_alerts")
    op.drop_table("sos_contact_alerts")
    op.drop_index("ix_sos_events_contact_ack_deadline_at", table_name="sos_events")
    op.drop_column("sos_events", "contact_escalated_at")
    op.drop_column("sos_events", "contact_ack_deadline_at")
    op.drop_column("emergency_contacts", "sms_consent")
