"""add first_name, last_name and phone_code to accounts

Revision ID: v0003
"""

import sqlalchemy as sa
from alembic import op

revision = 'v0003'
down_revision = 'v0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('accounts', sa.Column('first_name', sa.String(length=60), server_default='', nullable=False))
    op.add_column('accounts', sa.Column('last_name', sa.String(length=60), server_default='', nullable=False))
    op.add_column('accounts', sa.Column('phone_code', sa.String(length=8), server_default='+91', nullable=False))


def downgrade() -> None:
    op.drop_column('accounts', 'phone_code')
    op.drop_column('accounts', 'last_name')
    op.drop_column('accounts', 'first_name')
