---
applyTo: "src/agents/**"
---

# Agents — Python AI Agent

## Module Structure

- `simple_agent.py` — Main entry point. Contains LLM client classes and n8n output formatting.
- `hello_world.py` — Minimal test script for verifying n8n can execute Python on the host.
- Tests live in `tests/` at the project root (`test_prompts.py`, `test_whatsapp.py`).

## Class Hierarchy

```
BaseLLMClient (ABC)
  └── GeminiClient
        ├── query()              — Basic Gemini query
        └── query_with_search()  — Query with Google Search grounding + thinking
```

- `LLMResponse` — Standardized response wrapper (content, model, sources, usage, error)
- `N8NOutput` — Formats output as JSON for n8n to parse from stdout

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
