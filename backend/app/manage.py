"""Operator commands: python -m app.manage <migrate|seed|setup|check|purge-anonymous>."""

import argparse
import sys

from app import seeds
from app.config import get_settings
from app.db import migrate, users


def seed() -> None:
    """Reference data always; demo data only in demo mode."""
    seeds.seed_reference()
    if get_settings().demo_mode:
        seeds.seed_demo()


def setup() -> None:
    migrate.upgrade()
    seed()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.manage", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("migrate", help="bring the schema up to date")
    commands.add_parser("seed", help="load reference data, and demo data in demo mode")
    commands.add_parser("setup", help="migrate, then seed")
    commands.add_parser("check", help="report configuration that is unfit for production")
    purge = commands.add_parser("purge-anonymous", help="delete idle anonymous devices and their trips")
    purge.add_argument("--days", type=int, default=90)
    args = parser.parse_args(argv)

    if args.command == "check":
        problems = get_settings().problems()
        print("\n".join(problems) or "configuration is acceptable", file=sys.stderr if problems else sys.stdout)
        return 1 if problems else 0
    if args.command == "purge-anonymous":
        print(f"removed {users.purge_anonymous(args.days)} anonymous users")
    else:
        {"migrate": migrate.upgrade, "seed": seed, "setup": setup}[args.command]()
    return 0


if __name__ == "__main__":
    sys.exit(main())
