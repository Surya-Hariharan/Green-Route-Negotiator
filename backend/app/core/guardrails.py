"""Language models write templates, never figures: every number is filled in here from computed values."""

import re

from app.core.models import AGENT_ROLES

MAX_CHARS = 600
_PLACEHOLDER = re.compile(r"\{([a-z0-9_.]+)\}")
_UNIT_NAMES = re.compile(r"CO[2₂]", re.I)  # the one digit prose may contain
_SPELLED_NUMBER = re.compile(
    r"\b(?:eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty"
    r"|hundred|thousand|lakh|million|dozen)\b"
    # small numbers are ordinary words ("one of the options") unless they measure something
    r"|\b(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|half(?:[ -]an?)?)[ -]+"
    r"(?:minutes?|mins?|hours?|rupees?|grams?|kilograms?|kg|km|kilomet(?:er|re)s?|percent)\b", re.I)
_SHARED = re.compile(r"\b(?:shared[ -](?:cars?|rides?)|car[ -]?pool\w*|ride[ -]?shar\w*)", re.I)
_MODE_WORDS = {
    "car": r"cars?|driv(?:e|es|ing)",
    "two_wheeler": r"two[ _-]?wheelers?|motor[ -]?bikes?|motorcycles?|scooters?",
    "cycling": r"cycl(?:e|es|ing|ist)|bicycles?|(?<!motor )(?<!motor-)bikes?",
    "bus": r"bus(?:es)?",
    "metro": r"metro|trains?",
}


class GuardrailError(ValueError):
    pass


def mentioned_modes(text: str) -> set[str]:
    found = {"shared_car"} if _SHARED.search(text) else set()
    rest = _SHARED.sub(" ", text)
    found |= {mode for mode, words in _MODE_WORDS.items() if re.search(rf"\b(?:{words})\b", rest, re.I)}
    return found


def render(template: object, values: dict[str, float], modes: set[str] | None = None) -> str:
    """Fill a model's template. `modes` limits which modes it may talk about."""
    if not isinstance(template, str) or not template.strip() or len(template) > MAX_CHARS:
        raise GuardrailError("narration is missing or too long")
    prose = _UNIT_NAMES.sub("", _PLACEHOLDER.sub(" ~ ", template))  # ~ keeps "a {x} minute walk" legal
    if re.search(r"[\d{}]", prose) or _SPELLED_NUMBER.search(prose):
        raise GuardrailError(f"narration writes its own figure: {template!r}")
    if modes is not None and (stray := mentioned_modes(prose) - modes):
        raise GuardrailError(f"narration talks about {sorted(stray)}: {template!r}")
    if unknown := set(_PLACEHOLDER.findall(template)) - values.keys():
        raise GuardrailError(f"narration uses unknown placeholder(s) {sorted(unknown)}")
    return _PLACEHOLDER.sub(lambda m: f"{values[m.group(1)]:g}", template)


def panel(arguments: object) -> dict[str, str]:
    """Exactly one message from each agent."""
    if not isinstance(arguments, list) or len(arguments) != len(AGENT_ROLES):
        raise GuardrailError("a round needs exactly one argument per agent")
    messages = {a.get("agent"): a.get("message") for a in arguments if isinstance(a, dict)}
    if set(messages) != set(AGENT_ROLES):
        raise GuardrailError(f"a round needs exactly one argument per agent, got {sorted(map(str, messages))}")
    return messages
