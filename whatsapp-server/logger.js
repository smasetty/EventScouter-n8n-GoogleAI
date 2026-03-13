const pino = require('pino');
const path = require('path');
const fs = require('fs');

// Ensure logs directory exists
const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

// Log file paths
const LOG_FILE = path.join(logsDir, 'whatsapp-server.log');
const ERROR_LOG_FILE = path.join(logsDir, 'error.log');

// Log rotation configuration
const LOG_ROTATION_CONFIG = {
    // Rotate when file exceeds 10MB
    size: process.env.LOG_MAX_SIZE || '10m',
    // Keep logs for 7 days
    frequency: process.env.LOG_FREQUENCY || 'daily',
    // Keep max 7 rotated files (1 week of history)
    limit: { count: parseInt(process.env.LOG_MAX_FILES || '7', 10) },
    // Include timestamp in rotated file names: whatsapp-server.2026-03-13.log
    dateFormat: 'yyyy-MM-dd',
};

// Create transport for file output with rotation
const transport = pino.transport({
    targets: [
        // Console output with pretty printing in development
        {
            target: 'pino-pretty',
            level: process.env.LOG_LEVEL || 'debug',
            options: {
                colorize: true,
                translateTime: 'SYS:standard',
                ignore: 'pid,hostname',
                messageFormat: '{msg}',
            },
        },
        // JSON file output with rotation for all logs
        {
            target: 'pino-roll',
            level: 'debug',
            options: {
                file: LOG_FILE,
                size: LOG_ROTATION_CONFIG.size,
                frequency: LOG_ROTATION_CONFIG.frequency,
                limit: LOG_ROTATION_CONFIG.limit,
                dateFormat: LOG_ROTATION_CONFIG.dateFormat,
                mkdir: true,
            },
        },
        // Separate error log file with rotation
        {
            target: 'pino-roll',
            level: 'error',
            options: {
                file: ERROR_LOG_FILE,
                size: LOG_ROTATION_CONFIG.size,
                frequency: LOG_ROTATION_CONFIG.frequency,
                limit: LOG_ROTATION_CONFIG.limit,
                dateFormat: LOG_ROTATION_CONFIG.dateFormat,
                mkdir: true,
            },
        },
    ],
});

// Create the main logger
const logger = pino({
    level: process.env.LOG_LEVEL || 'debug',
    base: {
        service: 'whatsapp-server',
        version: require('./package.json').version,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
        level: (label) => ({ level: label }),
    },
}, transport);

// Create child loggers for different contexts
const connectionLogger = logger.child({ context: 'connection' });
const messageLogger = logger.child({ context: 'message' });
const apiLogger = logger.child({ context: 'api' });
const errorLogger = logger.child({ context: 'error' });

// Helper to safely stringify objects (handles circular references)
function safeStringify(obj, maxDepth = 3) {
    const seen = new WeakSet();
    return JSON.stringify(obj, (key, value) => {
        if (typeof value === 'object' && value !== null) {
            if (seen.has(value)) return '[Circular]';
            seen.add(value);
        }
        return value;
    }, 2);
}

// Extract useful error information
function formatError(error) {
    if (!error) return { message: 'Unknown error' };
    
    return {
        message: error.message || String(error),
        code: error.code || 'UNKNOWN',
        statusCode: error.output?.statusCode,
        stack: error.stack?.split('\n').slice(0, 5).join('\n'),
        name: error.name,
        // Baileys-specific error data
        data: error.data ? safeStringify(error.data) : undefined,
    };
}

// Critical events that should always be visible in systemctl status
const CRITICAL_CONNECTION_EVENTS = ['connected', 'disconnected', 'connecting'];

// Log connection events
function logConnectionEvent(event, details = {}) {
    const timestamp = new Date().toISOString();
    const message = `Connection: ${event}`;
    
    connectionLogger.info({
        event,
        timestamp,
        ...details,
    }, message);
    
    // Ensure critical events are visible in systemctl status
    if (CRITICAL_CONNECTION_EVENTS.includes(event)) {
        const icon = event === 'connected' ? '✅' : event === 'disconnected' ? '❌' : '🔄';
        console.log(`[${timestamp}] ${icon} CRITICAL: ${message}`);
    }
}

// Log connection errors
function logConnectionError(event, error, details = {}) {
    const timestamp = new Date().toISOString();
    const message = `Connection Error: ${event} - ${error?.message || 'Unknown error'}`;
    
    connectionLogger.error({
        event,
        timestamp,
        error: formatError(error),
        ...details,
    }, message);
    
    // Always show connection errors in systemctl status
    console.error(`[${timestamp}] ❌ CRITICAL: ${message}`);
}

// Log message operations
function logMessageSend(type, recipient, options = {}) {
    const requestId = options.requestId || generateRequestId();
    const timestamp = new Date().toISOString();
    
    messageLogger.info({
        action: 'send_start',
        type,
        recipient: maskPhoneNumber(recipient),
        requestId,
        timestamp,
        messageLength: options.messageLength,
    }, `Sending ${type} message to ${maskPhoneNumber(recipient)}`);
    
    return requestId;
}

function logMessageSendSuccess(type, recipient, requestId, details = {}) {
    const timestamp = new Date().toISOString();
    const duration = details.startTime ? Date.now() - details.startTime : undefined;
    
    messageLogger.info({
        action: 'send_success',
        type,
        recipient: maskPhoneNumber(recipient),
        requestId,
        timestamp,
        durationMs: duration,
        messageId: details.messageId,
    }, `✅ Message sent successfully to ${maskPhoneNumber(recipient)} in ${duration}ms`);
}

function logMessageSendError(type, recipient, requestId, error, details = {}) {
    const timestamp = new Date().toISOString();
    const duration = details.startTime ? Date.now() - details.startTime : undefined;
    const message = `❌ Message send failed to ${maskPhoneNumber(recipient)}: ${error.message}`;
    
    messageLogger.error({
        action: 'send_error',
        type,
        recipient: maskPhoneNumber(recipient),
        requestId,
        timestamp,
        durationMs: duration,
        error: formatError(error),
        retryable: isRetryableError(error),
    }, message);
    
    // Always show send errors in systemctl status
    console.error(`[${timestamp}] CRITICAL: ${message} [${requestId}]`);
}

// Log incoming messages
function logMessageReceived(message, details = {}) {
    const timestamp = new Date().toISOString();
    
    messageLogger.debug({
        action: 'received',
        timestamp,
        from: message.key?.remoteJid ? maskPhoneNumber(message.key.remoteJid) : 'unknown',
        type: message.message ? Object.keys(message.message)[0] : 'unknown',
        messageId: message.key?.id,
        isGroup: message.key?.remoteJid?.includes('@g.us'),
        pushName: message.pushName,
        ...details,
    }, `📩 Message received from ${maskPhoneNumber(message.key?.remoteJid || 'unknown')}`);
}

// Log API requests
function logApiRequest(req, details = {}) {
    const requestId = req.requestId || generateRequestId();
    const timestamp = new Date().toISOString();
    
    apiLogger.info({
        action: 'request',
        method: req.method,
        path: req.path,
        requestId,
        timestamp,
        userAgent: req.get('User-Agent'),
        ip: req.ip || req.connection?.remoteAddress,
        body: sanitizeRequestBody(req.body),
        ...details,
    }, `→ ${req.method} ${req.path}`);
    
    return requestId;
}

function logApiResponse(req, res, requestId, details = {}) {
    const timestamp = new Date().toISOString();
    const duration = details.startTime ? Date.now() - details.startTime : undefined;
    
    const logFn = res.statusCode >= 400 ? apiLogger.warn : apiLogger.info;
    
    logFn.call(apiLogger, {
        action: 'response',
        method: req.method,
        path: req.path,
        requestId,
        timestamp,
        statusCode: res.statusCode,
        durationMs: duration,
        ...details,
    }, `← ${req.method} ${req.path} ${res.statusCode} (${duration}ms)`);
}

// Log reconnection attempts
function logReconnectAttempt(attempt, maxAttempts, delay) {
    const timestamp = new Date().toISOString();
    const message = `🔄 Reconnect attempt ${attempt}/${maxAttempts} in ${Math.round(delay/1000)}s`;
    
    connectionLogger.warn({
        action: 'reconnect_attempt',
        attempt,
        maxAttempts,
        delayMs: delay,
        timestamp,
    }, message);
    
    // Always show reconnect attempts in systemctl status
    console.log(`[${timestamp}] CRITICAL: ${message}`);
}

// Log QR code generation
function logQrGenerated() {
    const timestamp = new Date().toISOString();
    const message = '📱 QR code generated - scan with WhatsApp';
    
    connectionLogger.info({
        action: 'qr_generated',
        timestamp,
    }, message);
    
    // Always show QR prompt in systemctl status
    console.log(`[${timestamp}] CRITICAL: ${message}`);
}

// Utility functions
function generateRequestId() {
    return `req_${Date.now().toString(36)}_${Math.random().toString(36).substr(2, 9)}`;
}

function maskPhoneNumber(phone) {
    if (!phone) return 'unknown';
    // Remove @s.whatsapp.net or @g.us suffix for cleaner logs
    const cleanPhone = phone.replace(/@[sg]\.(?:whatsapp\.net|us)$/, '');
    if (cleanPhone.length <= 6) return cleanPhone;
    return cleanPhone.slice(0, 4) + '****' + cleanPhone.slice(-3);
}

function sanitizeRequestBody(body) {
    if (!body) return undefined;
    const sanitized = { ...body };
    // Don't log full message content, just length
    if (sanitized.message) {
        sanitized.messageLength = sanitized.message.length;
        delete sanitized.message;
    }
    // Mask phone number
    if (sanitized.phone) {
        sanitized.phone = maskPhoneNumber(sanitized.phone);
    }
    return sanitized;
}

function isRetryableError(error) {
    const retryableCodes = [
        'ECONNRESET', 
        'ETIMEDOUT', 
        'ENOTFOUND',
        'EAI_AGAIN',
        'ECONNREFUSED',
    ];
    const retryableStatusCodes = [408, 425, 429, 500, 502, 503, 504];
    
    return (
        retryableCodes.includes(error.code) ||
        retryableStatusCodes.includes(error.output?.statusCode)
    );
}

// Express middleware for request logging
function requestLoggerMiddleware(req, res, next) {
    const startTime = Date.now();
    req.requestId = generateRequestId();
    
    logApiRequest(req);
    
    // Capture response
    const originalSend = res.send;
    res.send = function(body) {
        logApiResponse(req, res, req.requestId, { startTime });
        return originalSend.call(this, body);
    };
    
    next();
}

// Baileys logger (for internal Baileys operations)
const baileysLogger = pino({
    level: process.env.BAILEYS_LOG_LEVEL || 'warn',
    base: { context: 'baileys' },
    timestamp: pino.stdTimeFunctions.isoTime,
}, transport);

module.exports = {
    logger,
    connectionLogger,
    messageLogger,
    apiLogger,
    errorLogger,
    baileysLogger,
    
    // Logging functions
    logConnectionEvent,
    logConnectionError,
    logMessageSend,
    logMessageSendSuccess,
    logMessageSendError,
    logMessageReceived,
    logApiRequest,
    logApiResponse,
    logReconnectAttempt,
    logQrGenerated,
    
    // Middleware
    requestLoggerMiddleware,
    
    // Utilities
    generateRequestId,
    maskPhoneNumber,
    formatError,
    safeStringify,
    isRetryableError,
    
    // Constants
    LOG_FILE,
    ERROR_LOG_FILE,
};
