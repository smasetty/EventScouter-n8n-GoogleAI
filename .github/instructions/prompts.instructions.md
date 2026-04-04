---
applyTo: "prompts/**"
---

# Prompts — YAML-Based Prompt Management

## Module Structure

- `__init__.py` — Package exports: `Prompt`, `load_prompt`, `list_prompts`
- `prompt.py` — `Prompt` dataclass with `render()` and `get_metadata()` methods
- `loader.py` — YAML file loader and prompt directory listing
- `events/` — Category directory containing event search prompts

## YAML Prompt File Format

```yaml
# Header comments with metadata
name: prompt_identifier
version: "1.0.0"

config:
  temperature: 0.3
  thinking_budget: -1    # -1 = unlimited thinking
  max_tokens: 8192

system_prompt: |
  System-level instructions for the AI.

user_prompt: |
  User prompt template with {variable_name} placeholders.
  Variables are substituted at render time using Python str.format().
```

## Adding a New Prompt

1. Create a YAML file in the appropriate category directory (e.g., `events/`)
2. Follow the format above — all fields are optional except `user_prompt`
3. Use `{variable_name}` syntax for template variables (Python `str.format`)
4. Update the version when modifying an existing prompt

## Usage from Python

```python
from prompts import load_prompt, list_prompts

# Load by relative path from prompts/ directory
prompt = load_prompt("events/hyderabad_v1.yaml")

# Render with variables
user_text = prompt.render(start_date="February 22, 2026", end_date="March 04, 2026")

# Access components
system_text = prompt.system_prompt
temp = prompt.config["temperature"]
meta = prompt.get_metadata()  # {"name": "...", "version": "..."}

# List available prompts
all_prompts = list_prompts()            # All YAML files
event_prompts = list_prompts("events")  # Only events/ category
```

## Conventions

- **Naming**: `<category>/<location>_v<version>.yaml` (e.g., `events/hyderabad_v1.yaml`)
- **Versioning**: Bump the `version` field and filename suffix when making significant changes
- **WhatsApp formatting**: System prompts should instruct the AI to use WhatsApp-compatible formatting (`*bold*`, `_italic_`, `•` bullets, no markdown headers or links)
- **Variables**: Document required variables in YAML header comments
