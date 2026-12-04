"""Brings the database to the current schema."""

from pathlib import Path

from alembic import command
from alembic.config import Config

from app.config import get_settings

MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations"


def config() -> Config:
    built = Config()
    built.set_main_option("script_location", str(MIGRATIONS))
    built.set_main_option("sqlalchemy.url", get_settings().database_url.replace("%", "%%"))
    return built


def upgrade() -> None:
    command.upgrade(config(), "head")


def autogenerate(message: str, revision: str) -> None:
    """For developers: draft the next migration from the difference between tables.py and the database."""
    command.revision(config(), message=message, autogenerate=True, rev_id=revision)
