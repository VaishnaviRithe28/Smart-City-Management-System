"""foundation

Revision ID: 0001_foundation
Revises:
Create Date: 2026-11-24
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from geoalchemy2 import Geometry


revision: str = "0001_foundation"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    op.create_table(
        "departments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("code", sa.String(length=30), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_departments")),
        sa.UniqueConstraint("name", name=op.f("uq_departments_name")),
        sa.UniqueConstraint("code", name=op.f("uq_departments_code")),
    )
    op.create_index(op.f("ix_departments_id"), "departments", ["id"], unique=False)
    op.create_index(op.f("ix_departments_name"), "departments", ["name"], unique=False)
    op.create_index(op.f("ix_departments_code"), "departments", ["code"], unique=False)

    op.create_table(
        "wards",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("code", sa.String(length=30), nullable=False),
        sa.Column("geom", Geometry("MULTIPOLYGON", srid=4326), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_wards")),
        sa.UniqueConstraint("name", name=op.f("uq_wards_name")),
        sa.UniqueConstraint("code", name=op.f("uq_wards_code")),
    )
    op.create_index(op.f("ix_wards_id"), "wards", ["id"], unique=False)
    op.create_index(op.f("ix_wards_name"), "wards", ["name"], unique=False)
    op.create_index(op.f("ix_wards_code"), "wards", ["code"], unique=False)
    op.create_index("ix_wards_geom_gist", "wards", ["geom"], unique=False, postgresql_using="gist")

    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("username", sa.String(length=80), nullable=False),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=20), server_default="citizen", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("is_verified", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("must_change_password", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
        sa.UniqueConstraint("email", name=op.f("uq_users_email")),
        sa.UniqueConstraint("username", name=op.f("uq_users_username")),
    )
    op.create_index(op.f("ix_users_id"), "users", ["id"], unique=False)
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=False)
    op.create_index(op.f("ix_users_username"), "users", ["username"], unique=False)
    op.create_index(op.f("ix_users_role"), "users", ["role"], unique=False)

    op.create_table(
        "citizens",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("ward_id", sa.Integer(), nullable=True),
        sa.Column("phone", sa.String(length=30), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("receive_notifications", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_citizens_user_id_users"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["ward_id"], ["wards.id"], name=op.f("fk_citizens_ward_id_wards"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_citizens")),
        sa.UniqueConstraint("user_id", name=op.f("uq_citizens_user_id")),
    )
    op.create_index(op.f("ix_citizens_id"), "citizens", ["id"], unique=False)
    op.create_index(op.f("ix_citizens_user_id"), "citizens", ["user_id"], unique=False)
    op.create_index(op.f("ix_citizens_ward_id"), "citizens", ["ward_id"], unique=False)

    op.create_table(
        "officers",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("department_id", sa.Integer(), nullable=False),
        sa.Column("ward_id", sa.Integer(), nullable=True),
        sa.Column("employee_code", sa.String(length=40), nullable=False),
        sa.Column("phone", sa.String(length=30), nullable=True),
        sa.Column("skills", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("is_available", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("max_active_assignments", sa.Integer(), server_default="8", nullable=False),
        sa.Column("last_known_location", Geometry("POINT", srid=4326), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_officers_user_id_users"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["department_id"], ["departments.id"], name=op.f("fk_officers_department_id_departments"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["ward_id"], ["wards.id"], name=op.f("fk_officers_ward_id_wards"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_officers")),
        sa.UniqueConstraint("user_id", name=op.f("uq_officers_user_id")),
        sa.UniqueConstraint("employee_code", name=op.f("uq_officers_employee_code")),
    )
    op.create_index(op.f("ix_officers_id"), "officers", ["id"], unique=False)
    op.create_index(op.f("ix_officers_user_id"), "officers", ["user_id"], unique=False)
    op.create_index(op.f("ix_officers_department_id"), "officers", ["department_id"], unique=False)
    op.create_index(op.f("ix_officers_ward_id"), "officers", ["ward_id"], unique=False)
    op.create_index(op.f("ix_officers_employee_code"), "officers", ["employee_code"], unique=False)
    op.create_index("ix_officers_last_known_location_gist", "officers", ["last_known_location"], unique=False, postgresql_using="gist")


def downgrade() -> None:
    op.drop_index("ix_officers_last_known_location_gist", table_name="officers")
    op.drop_index(op.f("ix_officers_employee_code"), table_name="officers")
    op.drop_index(op.f("ix_officers_ward_id"), table_name="officers")
    op.drop_index(op.f("ix_officers_department_id"), table_name="officers")
    op.drop_index(op.f("ix_officers_user_id"), table_name="officers")
    op.drop_index(op.f("ix_officers_id"), table_name="officers")
    op.drop_table("officers")

    op.drop_index(op.f("ix_citizens_ward_id"), table_name="citizens")
    op.drop_index(op.f("ix_citizens_user_id"), table_name="citizens")
    op.drop_index(op.f("ix_citizens_id"), table_name="citizens")
    op.drop_table("citizens")

    op.drop_index(op.f("ix_users_role"), table_name="users")
    op.drop_index(op.f("ix_users_username"), table_name="users")
    op.drop_index(op.f("ix_users_email"), table_name="users")
    op.drop_index(op.f("ix_users_id"), table_name="users")
    op.drop_table("users")

    op.drop_index("ix_wards_geom_gist", table_name="wards")
    op.drop_index(op.f("ix_wards_code"), table_name="wards")
    op.drop_index(op.f("ix_wards_name"), table_name="wards")
    op.drop_index(op.f("ix_wards_id"), table_name="wards")
    op.drop_table("wards")

    op.drop_index(op.f("ix_departments_code"), table_name="departments")
    op.drop_index(op.f("ix_departments_name"), table_name="departments")
    op.drop_index(op.f("ix_departments_id"), table_name="departments")
    op.drop_table("departments")
