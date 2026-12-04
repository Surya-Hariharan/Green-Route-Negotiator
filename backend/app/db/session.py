"""The engine and sessions."""

from functools import lru_cache

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings


@lru_cache(maxsize=1)
def engine() -> Engine:
    url = get_settings().database_url
    if url.startswith("sqlite"):
        built = create_engine(url, connect_args={"check_same_thread": False})

        @event.listens_for(built, "connect")
        def _pragmas(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")
            connection.execute("PRAGMA journal_mode=WAL")

        return built
    return create_engine(url, pool_pre_ping=True, pool_size=get_settings().database_pool_size)


@lru_cache(maxsize=1)
def _factory() -> sessionmaker:
    return sessionmaker(engine(), expire_on_commit=False)


def session() -> Session:
    return _factory()()


def insert_if_absent(s: Session, table, **values) -> None:
    """INSERT ... ON CONFLICT DO NOTHING, so two requests creating the same row cannot collide."""
    dialect = postgresql if s.get_bind().dialect.name == "postgresql" else sqlite
    s.execute(dialect.insert(table).values(**values).on_conflict_do_nothing())


def ping() -> None:
    with session() as s:
        s.execute(text("SELECT 1"))


def dispose() -> None:
    if engine.cache_info().currsize:
        engine().dispose()
    engine.cache_clear()
    _factory.cache_clear()
