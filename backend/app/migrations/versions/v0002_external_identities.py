"""external identities for social sign-in

Revision ID: v0002
"""

import sqlalchemy as sa
from alembic import op

from app.db import tables

revision = 'v0002'
down_revision = 'v0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('external_identities',
    sa.Column('provider', sa.String(length=16), nullable=False),
    sa.Column('subject', sa.String(length=255), nullable=False),
    sa.Column('user_id', sa.String(length=40), nullable=False),
    sa.Column('created_at', tables.UtcDateTime(timezone=True), nullable=False),
    sa.CheckConstraint("provider IN ('google', 'github')", name=op.f('ck_external_identities_provider_known')),
    sa.ForeignKeyConstraint(['user_id'], ['accounts.user_id'],
                            name=op.f('fk_external_identities_user_id_accounts'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('provider', 'subject', name=op.f('pk_external_identities')),
    sa.UniqueConstraint('user_id', 'provider', name=op.f('uq_external_identities_user_id_provider'))
    )


def downgrade() -> None:
    op.drop_table('external_identities')
