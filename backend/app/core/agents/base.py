"""What a specialist is: a figure it judges, and optionally adjustments, blocks and a narrower choice."""

from collections.abc import Callable
from dataclasses import dataclass

from app.core.models import Conditions, ModeMetrics

Metrics = dict[str, ModeMetrics]


@dataclass(frozen=True)
class Proposal:
    mode: str
    channel: str
    delta: float
    reason: str


@dataclass(frozen=True)
class Specialist:
    name: str
    value: Callable[[ModeMetrics, Conditions], float]  # lower is better
    propose: Callable[[Metrics, Conditions], list[Proposal]] = lambda metrics, conditions: []
    blocks: Callable[[Metrics, Conditions], dict[str, str]] = lambda metrics, conditions: {}
    shortlist: Callable[[list[str], Conditions], list[str]] = lambda modes, conditions: modes
