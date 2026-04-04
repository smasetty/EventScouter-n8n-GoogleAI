---
applyTo: "src/whatsapp-server/**"
---

# WhatsApp Server — Node.js Baileys REST API

## Module Structure

- `index.js` — Entry point. Creates Baileys WebSocket connection, handles reconnection, starts Express server.
- `app.js` — Express app factory with REST endpoints. Uses dependency injection via `createApp(dependencies)`.
- `logger.js` — Pino-based structured logging with file rotation (`pino-roll`), child loggers by context.
- Tests live in `tests/` at the project root (`api.test.js`, `utils.test.js`).

## Express App Pattern

Always use `createApp(dependencies)` to create the app — never access global state directly in route handlers:

```javascript
const app = createApp({
    getSock: () => mySocket,
    getConnectionStatus: () => 'connected',
    getQrCode: () => null,
    getReconnectAttempts: () => 0,
});
```

This pattern enables full mock injection for testing without needing the actual WhatsApp connection.

## API Endpoints

| Endpoint | Method | Body | Status Codes |
|----------|--------|------|-------------|
| `/health` | GET | — | 200 |
| `/send` | POST | `{ phone, message }` | 200, 400, 500, 503 |
| `/send-group` | POST | `{ groupId, message }` | 200, 400, 500, 503 |
| `/groups` | GET | — | 200, 500, 503 |

- 400: Missing required fields
- 503: WhatsApp not connected
- 500: Send or fetch failed

All responses include `requestId` for traceability.

## Logging Conventions

- Use child loggers: `connectionLogger`, `messageLogger`, `apiLogger`, `errorLogger`
- Use helper functions: `logMessageSend()`, `logMessageSendSuccess()`, `logMessageSendError()`
- Mask phone numbers in logs with `maskPhoneNumber()`
- Sanitize request bodies with `sanitizeRequestBody()`
- Critical events use `console.log()` for systemctl visibility — all other logging goes through Pino

## Connection Lifecycle

1. `connectWhatsApp()` initializes Baileys socket with auth state from `./auth/`
2. QR code displayed via `qrcode-terminal` on first auth
3. Exponential backoff on disconnect: `INITIAL_RETRY_DELAY=3000ms`, capped at `MAX_RETRY_DELAY=60000ms`, max `50` attempts
4. `cleanupSocket()` removes listeners and closes WebSocket before reconnect

## State Management

Module-level `state` object with getter/setter pattern:
```javascript
getState()   // Returns { sock, connectionStatus, qrCode, reconnectAttempts, reconnectTimeout }
setState({})  // Partial merge
resetState()  // Full reset to defaults
```

## Testing

```bash
npm test          # Run all tests (NODE_ENV=test)
npm run test:watch
npm run test:coverage
```

- Tests in `tests/*.test.js` (project root)
- Use `resetState()` in `beforeEach` to clean state
- Mock socket with `jest.fn()` for `sendMessage`, `groupFetchAllParticipating`
- Request logging middleware is skipped in test mode
- `jest.config.js` collects coverage for `app.js` only (not `index.js`)

## Dependencies

- `@whiskeysockets/baileys` — WhatsApp Web API
- `express` — HTTP server (v5)
- `pino` + `pino-pretty` + `pino-roll` — Structured logging with rotation
- `qrcode-terminal` — Terminal QR code display
- `jest` + `supertest` — Testing (devDependencies)
