# Copilot Instructions — n8n-orchestration

## Project Overview

Automated daily workflow running on a Raspberry Pi 5 that uses Google Gemini API with search grounding to find family-friendly events in Hyderabad, India, and delivers notifications via WhatsApp.

## Architecture

```
n8n (Docker :5678) ──SSH──▶ Python script (Gemini AI) ──stdout JSON──▶ n8n
                                                                         │
n8n ──HTTP POST──▶ WhatsApp Baileys server (Express :3000) ──▶ WhatsApp  │
                                                                         │
                              ◀── recipients/groupIds from JSON ─────────┘
```

**Data flow:** n8n schedule trigger → SSH into Pi to run `src/agents/simple_agent.py` → Python queries Gemini with search grounding → outputs N8NOutput JSON to stdout → n8n parses JSON → HTTP POST to WhatsApp server → message delivered.

## Component Map

| Directory | Language | Runtime | Purpose |
|-----------|----------|---------|---------|
| `src/agents/` | Python 3.11+ | venv | AI agent — Gemini API client with search grounding |
| `prompts/` | Python + YAML | venv | Prompt templates with variable rendering |
| `src/whatsapp-server/` | Node.js 18+ | npm | Express REST API wrapping Baileys WhatsApp WebSocket |
| `tests/` | Python + Node.js | venv/npm | Consolidated test suite |
| `docs/` | Markdown | — | Setup guides, TODOs |

## Coding Conventions

### Python (src/agents/, prompts/)
- Use type hints on all function signatures and class attributes
- Use `dataclasses` for data containers (see `prompts/prompt.py`)
- Use `ABC` + `@abstractmethod` for interface contracts (see `BaseLLMClient`)
- Use factory functions for object creation (see `get_client()`)
- Load secrets from `.env` via `python-dotenv`; never hardcode API keys
- Prefer f-strings for string formatting
- Output JSON to stdout for n8n consumption — no other prints in production mode

### Node.js (src/whatsapp-server/)
- Use `require()` (CommonJS) — this is not an ESM project
- Express apps must use `createApp(dependencies)` pattern for dependency injection and testability
- Use Pino for all logging — never use bare `console.log` (except critical systemctl-visible events in logger.js)
- Structure logs with child loggers by context: `connection`, `message`, `api`, `error`
- All API responses must include `requestId` for traceability
- Phone numbers are formatted as `<digits>@s.whatsapp.net`, groups as `<id>@g.us`

### General
- Keep `.env` out of git (already in `.gitignore`)
- YAML for prompt configuration, JSON for API contracts
- Prefer explicit error handling with structured error objects

## Testing Patterns

### Node.js (src/whatsapp-server/)
- Framework: Jest + supertest
- Run: `cd src/whatsapp-server && npm test` (sets `NODE_ENV=test` automatically)
- Tests go in `tests/*.test.js` (project root)
- Use `createApp({ getSock, getConnectionStatus, ... })` to inject mocks
- Skip request logging middleware in test mode (`NODE_ENV=test` check in `app.js`)
- Coverage: `npm run test:coverage`

### Python (src/agents/)
- Manual test scripts in `tests/` (project root, not pytest currently)
- Run: `./venv/bin/python tests/test_prompts.py`
- WhatsApp API tests: `./venv/bin/python tests/test_whatsapp.py --health`

## Security

- API keys live in `.env` only — load via `dotenv`
- WhatsApp auth credentials in `src/whatsapp-server/auth/` — never commit (in `.gitignore`)
- Mask phone numbers in logs (see `maskPhoneNumber()` in `logger.js`)
- Sanitize request bodies before logging (see `sanitizeRequestBody()` in `logger.js`)

## Key Contracts

### N8NOutput (Python → n8n)
The Python script MUST output exactly one JSON line to stdout:
```json
{
  "success": true,
  "message": "formatted WhatsApp message text",
  "recipients": ["919876543210", "120363421880728363@g.us"],
  "group_ids": ["120363421880728363@g.us"],
  "sources": [{"title": "...", "uri": "..."}],
  "error": null,
  "timestamp": "2026-02-21T10:30:00"
}
```

### WhatsApp Server API
| Endpoint | Method | Body | Returns |
|----------|--------|------|---------|
| `/health` | GET | — | `{ status, timestamp, qrPending, reconnectAttempts }` |
| `/send` | POST | `{ phone, message }` | `{ success, phone, timestamp, requestId, messageId }` |
| `/send-group` | POST | `{ groupId, message }` | `{ success, groupId, timestamp, requestId, messageId }` |
| `/groups` | GET | — | `{ groups: [{ id, name, participants }] }` |
