"""Alembic entry point; run through `python -m app.manage migrate`."""

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.db.tables import Base

url = context.config.get_main_option("sqlalchemy.url")
connectable = engine_from_config({"sqlalchemy.url": url}, prefix="sqlalchemy.", poolclass=pool.NullPool)

with connectable.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True,
                      render_as_batch=connection.dialect.name == "sqlite", user_module_prefix="tables.")
    with context.begin_transaction():
        context.run_migrations()
