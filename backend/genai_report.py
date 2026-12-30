"""
GridSight - GenAI Report Layer (Part 8, Member 3)

Generates plain-English household energy summaries grounded strictly in the JSON
outputs of /forecast, /segments, and /anomalies, with deterministic numeric validation.
"""
import json
import math
import os
import re
from decimal import Decimal

from dotenv import load_dotenv
from google import genai

load_dotenv()

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

SYSTEM_PROMPT = """You are a household energy report writer. You will be given a JSON object
with forecast, segmentation, and anomaly data. Write a short, plain-English summary (3-4 sentences).

RULES YOU MUST FOLLOW:
1. Only use numbers that appear in the JSON provided. Never calculate, estimate, or invent any number.
2. If a value needed to answer something isn't in the JSON, say so explicitly instead of guessing.
3. Keep the tone helpful and simple — this is for someone with no technical background.
4. Do not use technical terms like "MAPE", "cluster", or "z-score" — describe things in plain language.
"""

_NUMBER_RE = re.compile(r"\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+")


def _normalize_number(token: str) -> Decimal:
    """Convert a numeric string (with optional thousands commas) to a canonical Decimal."""
    value = Decimal(token.replace(",", ""))
    return Decimal(0) if value == 0 else value.normalize()


def _extract_allowed_numbers(value, allowed: set[Decimal]) -> None:
    """Recursively collect every numeric value from dicts, lists, numbers, and strings."""
    if isinstance(value, bool) or value is None:
        return
    if isinstance(value, (int, float)):
        if math.isfinite(value):
            number = Decimal(str(abs(value)))
            allowed.add(Decimal(0) if number == 0 else number.normalize())
        return
    if isinstance(value, str):
        for match in _NUMBER_RE.findall(value):
            allowed.add(_normalize_number(match))
        return
    if isinstance(value, dict):
        for item in value.values():
            _extract_allowed_numbers(item, allowed)
        return
    if isinstance(value, (list, tuple, set)):
        for item in value:
            _extract_allowed_numbers(item, allowed)


def validate_numbers(text: str, metrics: dict) -> tuple[bool, list[str]]:
    """Check that every number appearing in `text` exists numerically in `metrics`.

    Returns (is_valid, bad_numbers), where `bad_numbers` preserves first-seen order
    without duplicates.
    """
    allowed: set[Decimal] = set()
    _extract_allowed_numbers(metrics, allowed)

    bad_numbers: list[str] = []
    seen: set[str] = set()
    for raw in _NUMBER_RE.findall(text):
        normalized = _normalize_number(raw)
        if normalized not in allowed and raw not in seen:
            bad_numbers.append(raw)
            seen.add(raw)

    return (len(bad_numbers) == 0, bad_numbers)


def _round_metrics(obj, ndigits: int = 2):
    """Recursively round floats (skipping bools/ints) without mutating `obj`."""
    if isinstance(obj, bool):
        return obj
    if isinstance(obj, float):
        return round(obj, ndigits) if math.isfinite(obj) else obj
    if isinstance(obj, dict):
        return {k: _round_metrics(v, ndigits) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_round_metrics(item, ndigits) for item in obj]
    if isinstance(obj, tuple):
        return tuple(_round_metrics(item, ndigits) for item in obj)
    return obj


def _call_gemini(prompt: str) -> str:
    """Call Gemini using GEMINI_API_KEY and GEMINI_MODEL from the environment."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set in the environment or .env file")
    model = os.getenv("GEMINI_MODEL") or GEMINI_MODEL
    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config={"system_instruction": SYSTEM_PROMPT},
    )
    return (response.text or "").strip()


def generate_report(metrics: dict, _generator=None) -> dict:
    """Generate and numerically validate a plain-English energy summary.

    `_generator` is an optional callable `(prompt: str) -> str` for offline testing.
    Retries once with the flagged numbers if validation fails.
    """
    call = _generator if _generator is not None else _call_gemini
    rounded_metrics = _round_metrics(metrics, ndigits=2)
    metrics_json = json.dumps(rounded_metrics, indent=2, default=str)
    prompt = (
        "Here is the household energy data in JSON format:\n\n"
        f"{metrics_json}\n\n"
        "Write the plain-English summary now."
    )

    text = (call(prompt) or "").strip()
    is_valid, bad_numbers = validate_numbers(text, rounded_metrics)

    if not is_valid:
        retry_prompt = (
            f"{prompt}\n\n"
            "IMPORTANT CORRECTION: Your previous draft used numbers that do NOT appear "
            f"in the JSON above: {', '.join(bad_numbers)}. "
            "Remove or replace them. Only use numbers that appear in the JSON provided. "
            "Rewrite the 3-4 sentence plain-English summary now."
        )
        text = (call(retry_prompt) or "").strip()
        is_valid, bad_numbers = validate_numbers(text, rounded_metrics)

    return {
        "text": text,
        "validated": is_valid,
        "flagged_numbers": bad_numbers,
    }
