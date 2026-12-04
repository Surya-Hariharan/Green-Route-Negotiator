"""Groq narration with deterministic fallbacks. Every feature works without a key."""

import asyncio
import json
import logging
from functools import lru_cache

from app.config import get_settings
from app.core import guardrails
from app.core.agents.conditions import aqi_factor
from app.core.models import AGENT_ROLES, Conditions, Evaluation, sentence
from app.core.models import mode_name as label
from app.errors import LLMFailureError
from app.schemas import AgentArgument, CoordinatorNarration, ExplanationResponse, Transcript, TravelerNegotiation

logger = logging.getLogger(__name__)

# Fail fast: the deterministic fallback must arrive before clients give up (25s on mobile).
_CALL_TIMEOUT_S = 8.0
_PANEL_TIMEOUT_S = 15.0
TRAFFIC_DISCLOSURE = "Traffic in this demo is simulated: road riding times are scaled, not sensed live."
_TWO_WHEELER_LIMITATION = "Two-wheeler figures are estimates, not a dedicated motorcycle model."
_FIGURE = {"speed": ("duration_min", "min"), "cost": ("estimated_cost_inr", "INR"),
           "carbon": ("estimated_carbon_g", "g CO2")}


@lru_cache(maxsize=1)
def _client():
    from groq import AsyncGroq  # imported on first use to keep startup fast

    key = get_settings().groq_api_key
    if not key:
        raise LLMFailureError("GROQ_API_KEY is not configured")
    return AsyncGroq(api_key=key, timeout=_CALL_TIMEOUT_S, max_retries=0)


async def call_tool(model: str, system: str, user: str, name: str, parameters: dict, temperature: float) -> dict:
    """One forced tool call; any provider or parsing fault becomes LLMFailureError."""
    try:
        response = await _client().chat.completions.create(
            model=model,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
            tools=[{"type": "function", "function": {"name": name, "parameters": parameters}}],
            tool_choice={"type": "function", "function": {"name": name}},
            temperature=temperature, max_tokens=2048,
        )
        return json.loads(response.choices[0].message.tool_calls[0].function.arguments)
    except LLMFailureError:
        raise
    except Exception as exc:
        raise LLMFailureError(f"Groq {name} call failed: {exc}") from exc


def _object(**properties) -> dict:
    return {"type": "object", "properties": properties, "required": list(properties)}


# --- explanation -------------------------------------------------------------------------------

_PLACEHOLDER_RULE = """Never write a digit or a number in words. To quote a figure, write its placeholder exactly, \
for example {car.duration_min}; the server fills it in. Use only the placeholders listed."""
_EXPLAIN_SYSTEM = f"""You explain GreenRoute's mobility decision. A deterministic engine has ALREADY computed the \
figures and the decision (SWITCH, STAY, or RECOMMEND). Explain it in 2-3 plain sentences, or answer the user's \
objection using only the given facts. Mention only the modes named in the facts. Never change the decision. Never \
claim simulated traffic is live. If the user raises a factor not in the facts, say it is outside the current model. \
{_PLACEHOLDER_RULE}"""
_SAVINGS = (("time_saved_min", "time_added_min"), ("cost_saved_inr", "cost_added_inr"),
            ("carbon_saved_g", "carbon_added_g"))
_PLACES = {"time_saved_min": 0, "cost_saved_inr": 0, "carbon_saved_g": 0}  # nobody is saving 7.985 minutes


def _figures(f: dict) -> dict[str, float]:
    """What may be quoted. A negative saving is offered as an addition, so it cannot read as "saves -12"."""
    out = {}
    if f["score_advantage"] is not None:
        out["score_advantage"] = round(f["score_advantage"], 2)
    for saved, added in _SAVINGS:
        if value := round(f[saved] or 0, _PLACES[saved]):
            out[saved if value > 0 else added] = abs(value)
    return out


def _trade_off(f: dict) -> str:
    figures = _figures(f)
    wording = {"time_saved_min": "{:g} minutes", "cost_saved_inr": "Rs{:g}", "carbon_saved_g": "{:g}g CO2",
               "time_added_min": "takes {:g} minutes longer", "cost_added_inr": "costs Rs{:g} more",
               "carbon_added_g": "emits {:g}g more CO2"}
    saved = [wording[k].format(figures[k]) for k, _ in _SAVINGS if k in figures]
    added = [wording[k].format(figures[k]) for _, k in _SAVINGS if k in figures]
    text = f"it saves {_listed(saved)}" if saved else "it has the better score"
    return f"{text}, though it {_listed([a for a in added])}" if added else text


def _listed(items: list[str]) -> str:
    if len(items) < 3:
        return " and ".join(items)
    return f"{', '.join(items[:-1])}, and {items[-1]}"


def _summary(f: dict) -> str:
    if f["decision"] == "RECOMMEND":
        return (f"{label(f['recommended_mode'])} is the recommended mode for this trip: it has the best "
                "score, which weighs time, cost, and carbon using your preference weights.")
    if f["decision"] == "SWITCH":
        return (f"Switching to {label(f['recommended_mode'])} is recommended: compared with staying with "
                f"{label(f['current_mode'])} under the current conditions, {_trade_off(f)}.")
    return (f"Staying with {label(f['current_mode'])} is recommended -- no alternative meets both the "
            "score-advantage and minimum-savings thresholds under the current conditions.")


def _reason(f: dict) -> str:
    if f["decision"] == "STAY":
        return "No alternative cleared both the score-advantage gate and an absolute savings gate."
    if f["score_advantage"] is None:
        return f"{label(f['recommended_mode'])} was the only usable mode for this trip."
    reason = f"{label(f['recommended_mode'])} scores {f['score_advantage']:.2f} better (lower weighted penalty)"
    if f["decision"] == "SWITCH":
        return reason + ", clearing the score-advantage gate and at least one absolute savings threshold."
    return reason + " than the next-best mode considered for this trip."


def _limitations(f: dict) -> list[str]:
    return list(f["limitations"]) + ([TRAFFIC_DISCLOSURE] if f["is_simulated"] else [])


def _fallback_explanation(f: dict, category: str | None, text: str | None) -> ExplanationResponse:
    answers = {
        "what_changed": (
            "A simulated traffic surge slowed the road routes feeding this decision."
            if f["is_simulated"] else "Nothing has changed since the trip was first scored."
        ),
        "is_traffic_real": TRAFFIC_DISCLOSURE,
        "are_emissions_exact": "Carbon figures are estimates from sourced per-km factors, not vehicle measurements.",
        "why_this_mode": _reason(f),
        "unsupported_constraint": (f'"{text}"' if text else "That factor")
        + " is not represented in the current model, so the decision ignores it.",
    }
    return ExplanationResponse(
        summary=sentence(answers.get(category) or _summary(f)), reason=sentence(_reason(f)), decision=f["decision"],
        limitations=_limitations(f), confidence_note="Generated by the deterministic fallback template, not the LLM.",
        provider="deterministic-fallback",
    )


async def explain(f: dict, category: str | None, text: str | None) -> ExplanationResponse:
    """`f` holds the computed facts; see services.trips.explanation_facts."""
    if f["current_mode"] == "two_wheeler" or f["recommended_mode"] == "two_wheeler":
        f = {**f, "limitations": [*f["limitations"], _TWO_WHEELER_LIMITATION]}
    figures = _figures(f)
    modes = {f["current_mode"], f["recommended_mode"], *f["blocked"]}
    prompt = (f"Decision: {f['decision']}\nCurrent mode: {label(f['current_mode'])}\n"
              f"Recommended mode: {label(f['recommended_mode'])}\nNotes: {_limitations(f)}\n"
              f"Placeholders and their values: { {f'{{{k}}}': v for k, v in figures.items()} }\n\n")
    if category == "unsupported_constraint" and text:
        prompt += f'The user raised: "{text}". It is not in the facts; say so plainly.'
    elif category:
        prompt += f"Answer the user's '{category}' question using only the facts."
    else:
        prompt += f'Explain why the decision is "{f["decision"]}".'
    schema = _object(summary={"type": "string"}, reason={"type": "string"},
                     decision={"type": "string", "enum": [f["decision"]]})
    try:
        args = await call_tool(get_settings().groq_model_explanation, _EXPLAIN_SYSTEM, prompt,
                               "submit_explanation", schema, 0.1)
        if args.get("decision") != f["decision"]:
            raise guardrails.GuardrailError(f"explanation says {args.get('decision')!r}, not {f['decision']!r}")
        return ExplanationResponse(
            summary=guardrails.render(args.get("summary"), figures, modes),
            reason=guardrails.render(args.get("reason"), figures, modes),
            decision=f["decision"], limitations=_limitations(f),
            confidence_note="Narrated by a language model; the server filled in every figure.", provider="groq",
        )
    except (LLMFailureError, ValueError, TypeError, AttributeError) as exc:
        logger.warning("explanation falling back: %s", exc)
        return _fallback_explanation(f, category, text)


# --- agent negotiation -------------------------------------------------------------------------

_VOICES = f"""The 4 agents: speed (shortest door-to-door duration_min), cost (lowest estimated_cost_inr), carbon \
(lowest estimated_carbon_g), conditions (rain and air quality; it may rule modes out). Each agent's position is \
already fixed. Each message mentions only that agent's mode and the winner (the conditions agent may also name \
ruled-out modes). 1-2 sentences each. {_PLACEHOLDER_RULE}"""
_COORDINATOR_SYSTEM = f"""You are the Coordinator. A deterministic engine has ALREADY chosen the winner. Narrate \
why in 2-3 sentences. Mention no mode except the winner, even if another scores higher. {_PLACEHOLDER_RULE}"""
_VERDICT_BASIS = {
    "RECOMMEND": "the winner has the best score for the traveller's weights",
    "SWITCH": "the traveller should switch to the winner because it clears both switch gates",
    "STAY": "the traveller should stay with the winner because no alternative clears both switch gates",
}


def _conditions_opening(mode: str, blocked: dict[str, str], context: Conditions) -> str:
    weather = context.weather
    if weather and weather.get("is_raining"):
        opening = f"It is raining ({weather['temp_c']:g}°C), so I back {label(mode)}."
    elif aqi_factor(context.aqi):
        opening = f"Air quality is poor, so I back {label(mode)} for the lowest exposure."
    elif weather:
        opening = f"No rain right now ({weather['temp_c']:g}°C), so I back {label(mode)} as the quickest."
    else:
        opening = f"No live weather or air-quality warning, so I back {label(mode)} only as the quickest option."
    return opening + "".join(f" I have ruled out {label(m)} because of {cause}." for m, cause in blocked.items())


def _fallback_negotiation(modes: dict, evaluation: Evaluation, context: Conditions) -> Transcript:
    verdict = evaluation.verdict
    winner, staying = verdict.recommended_mode, verdict.decision == "STAY"
    positions = {a.agent: a.advocates for a in evaluation.assessments}

    def value(agent: str, mode: str) -> str:
        field, unit = _FIGURE[agent]
        return f"{getattr(modes[mode], field):g} {unit}"

    def outcome() -> str:
        if staying:
            return f"we stay with {label(winner)}"
        if verdict.decision == "SWITCH":
            return f"the decision is to switch to {label(winner)}"
        return "the weighted score selects it"

    def concession(mode: str) -> str:
        if staying:
            return f"no alternative clears both switch gates, so we stay with {label(winner)}"
        if mode == verdict.top_mode:
            return f"it does not clear both switch gates, so {label(winner)} is chosen"
        return f"{label(winner)} comes out ahead once everything is weighed"

    first, second = [], []
    for agent in AGENT_ROLES:
        mode = positions[agent]
        won = mode == winner
        if agent == "conditions":
            opening = _conditions_opening(mode, verdict.blocked, context)
            closing = (f"Holding position: {label(mode)} suits conditions and {outcome()}." if won
                       else f"Conceding: {concession(mode)}.")
        else:
            opening = f"{label(mode)} leads on {agent}: {value(agent, mode)}, the lowest among the allowed modes."
            closing = (
                f"Holding position: {label(mode)} still leads on {agent} at {value(agent, mode)}, and {outcome()}."
                if won else
                f"Conceding: {label(mode)} wins on {agent} alone at {value(agent, mode)}, but {concession(mode)}."
            )
        first.append(AgentArgument(agent=agent, round=1, mode_advocated=mode, message=sentence(opening)))
        second.append(AgentArgument(agent=agent, round=2, mode_advocated=mode, message=closing,
                                    stance="rebut" if won else "concede"))
    weighed = "time, cost, carbon, and air exposure" if aqi_factor(context.aqi) else "time, cost, and carbon"
    basis = {
        "RECOMMEND": f"the weighted score selects {label(winner)} as the best balance of {weighed} for your weights",
        "SWITCH": f"the decision is to switch to {label(winner)}, which clears both switch gates",
        "STAY": f"the decision is to stay with {label(winner)}, because no alternative clears both switch gates",
    }[verdict.decision]
    return Transcript(round_1=first, round_2=second, coordinator=CoordinatorNarration(
        winner=winner, summary=f"After two rounds, {basis}.", provider="deterministic-fallback"))


async def _panel_round(task: str, facts: str) -> dict[str, str]:
    fields = {"agent": {"type": "string", "enum": list(AGENT_ROLES)}, "message": {"type": "string"}}
    schema = _object(arguments={"type": "array", "items": _object(**fields), "minItems": 4, "maxItems": 4})
    args = await call_tool(get_settings().groq_model_negotiation, f"You simulate a negotiation panel. {_VOICES}",
                           f"{facts}\n\n{task}", "submit_arguments", schema, 0.3)
    return guardrails.panel(args.get("arguments"))


async def _groq_negotiation(modes: dict, evaluation: Evaluation, context: Conditions) -> Transcript:
    verdict = evaluation.verdict
    winner = verdict.recommended_mode
    positions = {a.agent: a.advocates for a in evaluation.assessments}
    values = {f"{k}.{field}": getattr(m, field) for k, m in modes.items() for field, _ in _FIGURE.values()}
    if context.weather:
        values["temp_c"] = context.weather["temp_c"]
    if context.aqi is not None:
        values["aqi"] = context.aqi
    facts = (f"Placeholders and their values: { {f'{{{k}}}': v for k, v in values.items()} }\n"
             f"Raining: {bool(context.weather and context.weather.get('is_raining'))}\n"
             f"Ruled out: {verdict.blocked}\nFixed positions: {positions}\nWinner: {winner}")

    def arguments(number: int, messages: dict[str, str]) -> list[AgentArgument]:
        out = []
        for agent in AGENT_ROLES:
            mode = positions[agent]
            allowed = {mode, winner} | (set(verdict.blocked) if agent == "conditions" else set())
            quotable = {k: v for k, v in values.items() if "." not in k or k.split(".")[0] in allowed}
            stance = None if number == 1 else ("rebut" if mode == winner else "concede")
            out.append(AgentArgument(agent=agent, round=number, mode_advocated=mode, stance=stance,
                                     message=guardrails.render(messages[agent], quotable, allowed)))
        return out

    first = arguments(1, await _panel_round("Give each agent's opening argument.", facts))
    said = "\n".join(f"- {a.agent} ({a.mode_advocated}): {a.message}" for a in first)
    second = arguments(2, await _panel_round(
        "Each agent now holds its position if its mode is the winner, and otherwise concedes.",
        f"{facts}\nRound 1:\n{said}"))
    args = await call_tool(
        get_settings().groq_model_negotiation, _COORDINATOR_SYSTEM,
        f"{facts}\ncomputed_winner: {winner}\nBasis: {_VERDICT_BASIS[verdict.decision]}", "submit_summary",
        _object(winner={"type": "string", "enum": list(modes)}, summary={"type": "string"}), 0.1,
    )
    if args.get("winner") != winner:
        raise guardrails.GuardrailError(f"coordinator declared {args.get('winner')!r}, computed {winner!r}")
    quotable = {k: v for k, v in values.items() if "." not in k or k.split(".")[0] == winner}
    summary = guardrails.render(args.get("summary"), quotable, {winner})
    return Transcript(round_1=first, round_2=second,
                      coordinator=CoordinatorNarration(winner=winner, summary=summary, provider="groq"))


async def negotiate(modes: dict, evaluation: Evaluation, context: Conditions) -> Transcript:
    """`modes` are the allowed ones; positions and the winner come from the evaluation."""
    try:
        return await asyncio.wait_for(_groq_negotiation(modes, evaluation, context), _PANEL_TIMEOUT_S)
    except (LLMFailureError, TimeoutError, ValueError, TypeError, KeyError, AttributeError) as exc:
        logger.warning("negotiation falling back: %s", exc)
        return _fallback_negotiation(modes, evaluation, context)


# --- traveller-to-traveller mediation ----------------------------------------------------------

_MEDIATOR_SYSTEM = f"""You mediate a rideshare between two travellers. Propose a short, fair deal that respects \
both. {_PLACEHOLDER_RULE}"""


async def mediate(candidate, departure_hour: float) -> TravelerNegotiation:
    string = {"type": "string"}
    values = {"walk_m": candidate.estimated_walk_m, "user_saving_inr": candidate.estimated_user_cost_saving_inr,
              "commuter_saving_inr": candidate.estimated_commuter_cost_saving_inr}
    try:
        args = await call_tool(
            get_settings().groq_model_negotiation, _MEDIATOR_SYSTEM,
            f"Traveller A departs at hour {departure_hour:g}. Traveller B is {candidate.commuter_name} "
            f"({candidate.commuter_mode}). Cooperation: {candidate.cooperation_type}. "
            f"Meeting point: {candidate.meeting_point_label}.\n"
            f"Placeholders and their values: { {f'{{{k}}}': v for k, v in values.items()} }",
            "submit_deal", _object(user_position=string, commuter_position=string, mediator_deal=string,
                                   deal_reached={"type": "boolean"}), 0.4,
        )
        texts = {k: guardrails.render(args.get(k), values)
                 for k in ("user_position", "commuter_position", "mediator_deal")}
        return TravelerNegotiation(**texts, deal_reached=args.get("deal_reached"))
    except (LLMFailureError, ValueError, TypeError, AttributeError) as exc:
        logger.info("mediation falling back: %s", exc)
    deal = {
        "shared_ride": f"Full journey shared. Meet at {candidate.meeting_point_label}.",
        "shared_first_leg": f"Share the ride to {candidate.split_point_label}, then split.",
        "relay": f"Share the ride to {candidate.relay_hub_label}, then continue by "
                 f"{candidate.relay_last_mile_mode}.",
    }[candidate.cooperation_type]
    return TravelerNegotiation(
        user_position="I am looking for a ride to my destination.",
        commuter_position=f"I can offer a {candidate.cooperation_type.replace('_', ' ')} if it fits my route.",
        mediator_deal=f"Deal reached: {deal} Both save costs and reduce emissions.", deal_reached=True,
    )
