from __future__ import annotations

import json
import logging
import re

from app.core.config import settings

logger = logging.getLogger(__name__)


class GeminiGenerationError(Exception):
    """Safe, provider-independent error for callers of the Gemini boundary."""


_BUSY_CODES = (500, 502, 503, 504)


def _is_busy_error(exc: Exception) -> bool:
    name = type(exc).__name__.lower()
    return getattr(exc, "code", None) in _BUSY_CODES or isinstance(exc, TimeoutError) or "timeout" in name


def generate_json(
    prompt: str,
    response_schema: dict[str, object],
    *,
    max_output_tokens: int = 4096,
) -> object:
    return generate_json_with_model(prompt, response_schema, max_output_tokens=max_output_tokens)[0]


def generate_json_with_model(
    prompt: str,
    response_schema: dict[str, object],
    *,
    max_output_tokens: int = 4096,
) -> tuple[object, str]:
    """Call Gemini with a structured-output schema and return the parsed JSON value.

    Tries the configured model first; if Google reports it busy/timed out, tries the
    fallback model once. Returns (parsed JSON, model that answered). Callers validate the returned value with their own Pydantic model.
    """
    if not settings.gemini_api_key:
        raise GeminiGenerationError("Gemini is not configured on the backend.")

    models = list(dict.fromkeys(m for m in (settings.gemini_model, settings.gemini_fallback_model) if m))
    last_exc: Exception | None = None
    for model in models:
        try:
            return _call_model(model, prompt, response_schema, max_output_tokens), model
        except GeminiGenerationError:
            raise
        except Exception as exc:
            last_exc = exc
            _log_failure(model, exc)
            if not _is_busy_error(exc):
                break
    assert last_exc is not None
    raise GeminiGenerationError(_safe_message(last_exc)) from None


def _call_model(model: str, prompt: str, response_schema: dict[str, object], max_output_tokens: int) -> object:
    from google import genai
    from google.genai import types

    client = genai.Client(
        api_key=settings.gemini_api_key,
        # Milliseconds. Fail fast so the fallback model gets a chance; no SDK retries.
        http_options=types.HttpOptions(timeout=45_000),
    )
    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=response_schema,
            # Thinking tokens can count against this budget, so keep headroom
            # to avoid truncated (unparseable) JSON.
            max_output_tokens=max_output_tokens,
            thinking_config=types.ThinkingConfig(thinking_level="LOW"),
        ),
    )
    if response.parsed is not None:
        return response.parsed
    if response.text:
        return json.loads(response.text)
    raise GeminiGenerationError("Gemini returned an empty response.")


def _log_failure(model: str, exc: Exception) -> None:
    # Log only the exception class and provider status/code, never the prompt or body.
    provider_message = getattr(exc, "message", None)
    safe_provider_message = None
    if isinstance(provider_message, str):
        safe_provider_message = re.sub(r"AIza[0-9A-Za-z_-]{20,}", "[REDACTED]", provider_message)[:300]
    logger.warning(
        "Gemini request failed (model=%s type=%s code=%s status=%s reason=%s)",
        model,
        type(exc).__name__,
        getattr(exc, "code", None),
        getattr(exc, "status", None),
        safe_provider_message,
    )


def _safe_message(exc: Exception) -> str:
    code = getattr(exc, "code", None)
    name = type(exc).__name__.lower()
    if isinstance(exc, ModuleNotFoundError):
        return "The Google Gen AI SDK is not installed in the backend environment."
    if code == 429:
        return "Gemini rate limit or quota reached. Check the API project's quota and try again later."
    if code in (401, 403):
        return "Gemini rejected the API key or the key does not have API access. Check backend configuration."
    if code == 404:
        return "The configured Gemini model was not found or is unavailable to this API project."
    if code in _BUSY_CODES:
        return "Gemini is busy right now (high demand on Google's side). Please try again in a few minutes."
    if code == 400:
        return "Gemini rejected the request. Check the model's structured-output compatibility."
    if "connecttimeout" in name or "connecterror" in name:
        return (
            "The backend could not connect to Google's Gemini API. Check outbound DNS, "
            "firewall, or proxy access to generativelanguage.googleapis.com:443."
        )
    if isinstance(exc, TimeoutError) or "timeout" in name:
        return "Gemini request timed out. Try again later."
    if isinstance(exc, json.JSONDecodeError):
        return "Gemini returned an incomplete response. Try again."
    return "The AI provider could not complete this request. Check the backend log for its safe status code."
