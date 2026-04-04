---
applyTo: "tests/**"
---

# Tests — Consolidated Test Suite

This directory contains all tests for the project, covering both Python and Node.js components.

## Test Files

| File | Language | Tests For | Runner |
|------|----------|-----------|--------|
| `api.test.js` | Node.js | `src/whatsapp-server/app.js` API endpoints | Jest + supertest |
| `utils.test.js` | Node.js | `src/whatsapp-server/app.js` utility functions & state | Jest |
| `test_prompts.py` | Python | `prompts/` loading, rendering, metadata | Manual script |
| `test_whatsapp.py` | Python | WhatsApp server HTTP API integration | Manual script |

## Running Tests

### Node.js (Jest)
```bash
cd src/whatsapp-server && npm test          # All JS tests
cd src/whatsapp-server && npm run test:watch # Watch mode
cd src/whatsapp-server && npm run test:coverage
```

Jest is configured in `src/whatsapp-server/jest.config.js` with `rootDir` pointing to the project root. Module resolution uses `modulePaths` to find dependencies from `src/whatsapp-server/node_modules/`.

### Python
```bash
./venv/bin/python tests/test_prompts.py              # Prompt tests
./venv/bin/python tests/test_whatsapp.py --health     # Health check
./venv/bin/python tests/test_whatsapp.py --phone NUM  # Send test message
```

## Conventions

### Node.js Tests
- Import source with `require('../src/whatsapp-server/app')`
- Use `createApp({ getSock, getConnectionStatus, ... })` to inject mock dependencies
- Call `resetState()` in `beforeEach` to clean module-level state between tests
- `NODE_ENV=test` is set automatically by npm scripts — this disables request logging middleware

### Python Tests
- These are manual test scripts (not pytest), using print-based output
- `sys.path` is set to the project root so `from prompts import ...` works
