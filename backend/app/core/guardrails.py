"""LLM output may narrate computed results. It may never change them or introduce numbers."""

import re

from app.core.models import Conditions, Evaluation

_NUMBER = re.compile(r"(?<![A-Z0-9.])-?\d+(?:\.\d+)?")
_THOUSANDS = re.compile(r"(?<=\d),(?=\d{3})")
_METRIC_FIELDS = ("duration_min", "estimated_cost_inr", "estimated_carbon_g")


class GuardrailError(ValueError):
    pass


def _fmt(value: float) -> str:
    return f"{float(value):g}"


def extract_numbers(text: str) -> set[str]:
    return {_fmt(m) for m in _NUMBER.findall(_THOUSANDS.sub("", text))}


def allowed_numbers(values) -> set[str]:
    return {_fmt(x) for v in values if v is not None for x in (v, round(v))}


def _negotiation_numbers(modes: dict, context: Conditions) -> set[str]:
    values = [getattr(m, field) for m in modes.values() for field in _METRIC_FIELDS]
    values += [(context.weather or {}).get(k) for k in ("temp_c", "dest_temp_c")]
    return allowed_numbers([*values, context.aqi])


def validate_transcript(transcript, modes: dict, evaluation: Evaluation, context: Conditions) -> None:
    allowed, winner = _negotiation_numbers(modes, context), evaluation.verdict.recommended_mode
    positions = {a.agent: a.advocates for a in evaluation.assessments}
    for arg in (*transcript.round_1, *transcript.round_2):
        expected = positions[arg.agent]
        if arg.mode_advocated != expected:
            raise GuardrailError(f"{arg.agent} advocated {arg.mode_advocated!r}, its assessment says {expected!r}")
        if bad := extract_numbers(arg.message) - allowed:
            raise GuardrailError(f"{arg.agent} argument uses unsupported number(s) {sorted(bad)}")
    if transcript.coordinator.winner != winner:
        raise GuardrailError(f"coordinator declared {transcript.coordinator.winner!r}, computed {winner!r}")
    counting_words = {"1", "2", "3", "4"}  # "two rounds", "4 agents"
    if bad := extract_numbers(transcript.coordinator.summary) - allowed - counting_words:
        raise GuardrailError(f"coordinator summary uses unsupported number(s) {sorted(bad)}")


def validate_explanation(output, decision: str, numbers: list) -> None:
    if output.decision != decision:
        raise GuardrailError(f"explanation says {output.decision!r}, computed decision is {decision!r}")
    if bad := (extract_numbers(output.summary) | extract_numbers(output.reason)) - allowed_numbers(numbers):
        raise GuardrailError(f"explanation uses unsupported number(s) {sorted(bad)}")
