---
applyTo: "src/agents/**"
---

# Agents — Python AI Agent

## Module Structure

- `simple_agent.py` — Main entry point invoked by n8n via SSH. Contains only `main()`.
- `llm_response.py` — `LLMResponse` standardized response wrapper.
- `n8n_output.py` — `N8NOutput` JSON formatter for n8n stdout contract.
- `base_client.py` — `BaseLLMClient` abstract interface (ABC).
- `gemini_client.py` — `GeminiClient` implementation + `get_client()` factory.
- `__init__.py` — Package exports.
- Tests live in `tests/` at the project root (`test_prompts.py`, `test_whatsapp.py`).

## Class Hierarchy

```
BaseLLMClient (ABC)                    ← base_client.py
  └── GeminiClient                     ← gemini_client.py
        ├── query()              — Basic Gemini query
        └── query_with_search()  — Query with Google Search grounding + thinking
```

- `LLMResponse` (`llm_response.py`) — Standardized response wrapper (content, model, sources, usage, error)
- `N8NOutput` (`n8n_output.py`) — Formats output as JSON for n8n to parse from stdout

## Adding a New LLM Provider

1. Create a new class inheriting from `BaseLLMClient`
2. Implement `query()` and `query_with_search()` methods returning `LLMResponse`
3. Register it in the `get_client()` factory function
4. The provider string is case-insensitive

## N8NOutput Contract

`N8NOutput.print_for_n8n()` must be the ONLY print statement when running in n8n mode. Any debug prints will break n8n's JSON parsing of stdout.

## Gemini API Patterns

- Client: `google.genai.Client(api_key=...)`
- Search grounding: `types.Tool(google_search=types.GoogleSearch())`
- Thinking mode: `types.ThinkingConfig(thinking_budget=N)` where `-1` = unlimited
- Extract grounding sources from `response.candidates[0].grounding_metadata.grounding_chunks`

## Prompt Loading

```python
from prompts import load_prompt
prompt = load_prompt("events/hyderabad_v1.yaml")
rendered = prompt.render(start_date="...", end_date="...")
```

Use `prompt.system_prompt`, `prompt.config["temperature"]`, etc. for LLM configuration.

## Dependencies

Managed in `requirements.txt` at project root. Activate venv before running:
```bash
source venv/bin/activate
pip install -r requirements.txt
```
