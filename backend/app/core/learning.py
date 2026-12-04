"""Preference learning. Each trip holds at most one lesson, and weights are replayed from the lessons."""

from app.core.models import PRESETS, Score

LEARNING_RATE = 0.05
MIN_WEIGHT = 0.01
MAX_UNITS = 1.0  # capped, so one long trip cannot swing the weights
KEYS = ("time", "cost", "carbon")


def preset(name: str) -> dict[str, float]:
    return dict(zip(KEYS, PRESETS[name], strict=True))


def lesson(chosen: Score, advised: Score) -> dict[str, float]:
    """How much better the chosen mode is than the advised one on each figure, in reference units."""
    return {key: max(-MAX_UNITS, min(MAX_UNITS, getattr(advised, f"{key}_units") - getattr(chosen, f"{key}_units")))
            for key in KEYS}


def learned_weights(lessons: list[dict[str, float]]) -> dict[str, float]:
    """Start balanced and nudge the weights toward what each choice was better at."""
    weights = preset("balanced")
    for taught in lessons:
        moved = {k: max(MIN_WEIGHT, w + LEARNING_RATE * taught[k]) for k, w in weights.items()}
        total = sum(moved.values())
        weights = {k: v / total for k, v in moved.items()}
    return weights
