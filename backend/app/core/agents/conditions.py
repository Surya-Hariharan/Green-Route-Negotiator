"""Conditions judges rain and air: it delays open modes, penalises exposure and rules out unsafe options."""

from app.core.agents.base import Metrics, Proposal, Specialist
from app.core.models import Conditions, ModeMetrics

# All thresholds and coefficients are assumptions, not measurements.
RAIN_DELAY_MIN = {"two_wheeler": 15.0, "cycling": 10.0}
ENCLOSED_MODES = ("car", "shared_car", "bus", "metro")
HEAVY_RAIN_MM = 7.6
AQI_CLEAN, AQI_SEVERE, AQI_FACTOR_CAP = 50.0, 250.0, 1.5
AQI_BLOCKS_CYCLING = 300.0
# How much a minute of each activity counts as exposure: faster breathing and less shelter count for more.
RIDE_EXPOSURE = {"car": 0.15, "two_wheeler": 0.8, "cycling": 1.3, "bus": 0.3, "metro": 0.15, "shared_car": 0.15}
LEG_EXPOSURE = {"walk": 1.0, "wait": 0.8, "park": 0.0}
EXPOSURE_REFERENCE_MIN = 30.0  # weighted minutes at AQI_SEVERE that cost one score unit
EXPOSURE_CAP_UNITS = 1.5


def aqi_factor(aqi: float | None) -> float:
    if aqi is None or aqi <= AQI_CLEAN:
        return 0.0
    return min((aqi - AQI_CLEAN) / (AQI_SEVERE - AQI_CLEAN), AQI_FACTOR_CAP)


def exposure_units(m: ModeMetrics, conditions: Conditions) -> float:
    if not (factor := aqi_factor(conditions.aqi)):
        return 0.0
    ride = RIDE_EXPOSURE.get(m.mode, 0.0)
    if m.legs:
        minutes = sum(leg.minutes * (ride if leg.kind == "ride" else LEG_EXPOSURE[leg.kind]) for leg in m.legs)
    else:
        minutes = (m.duration_min or 0.0) * ride
    return round(min(factor * minutes / EXPOSURE_REFERENCE_MIN, EXPOSURE_CAP_UNITS), 6)


def _propose(metrics: Metrics, conditions: Conditions) -> list[Proposal]:
    weather = conditions.weather
    if not (weather and weather.get("is_raining")):
        return []
    return [
        Proposal(mode, "duration_min", delay,
                 f"It is raining ({weather.get('description', 'Rain')}); +{delay:g} min for {mode} caution.")
        for mode, m in metrics.items() if m.available and (delay := RAIN_DELAY_MIN.get(mode))
    ]


def _blocks(metrics: Metrics, conditions: Conditions) -> dict[str, str]:
    weather = conditions.weather or {}
    sky = f"{weather.get('description', '')} {weather.get('dest_description', '')}".lower()
    blocked: dict[str, str] = {}
    if "thunder" in sky:
        blocked = {"cycling": "a thunderstorm", "two_wheeler": "a thunderstorm"}
    elif weather.get("precip_mm", 0) >= HEAVY_RAIN_MM or "heavy rain" in sky or "torrential" in sky:
        blocked = {"cycling": "heavy rain"}
    if conditions.aqi is not None and conditions.aqi >= AQI_BLOCKS_CYCLING:
        blocked.setdefault("cycling", "severe air pollution")
    return {mode: cause for mode, cause in blocked.items() if mode in metrics}


def _shortlist(modes: list[str], conditions: Conditions) -> list[str]:
    if conditions.weather and conditions.weather.get("is_raining"):
        return [m for m in modes if m in ENCLOSED_MODES] or modes
    return modes


SPECIALIST = Specialist(
    name="conditions", value=exposure_units, propose=_propose, blocks=_blocks, shortlist=_shortlist,
)
