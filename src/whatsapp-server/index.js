const { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const { 
    createApp, 
    getState, 
    setState, 
    getRetryDelay, 
    MAX_RECONNECT_ATTEMPTS 
} = require('./app');
const {
    logger,
    baileysLogger,
    logConnectionEvent,
    logConnectionError,
    logReconnectAttempt,
    logQrGenerated,
    logMessageReceived,
    formatError,
    LOG_FILE,
    ERROR_LOG_FILE,
} = require('./logger');

const PORT = process.env.PORT || 3000;

async function cleanupSocket() {
    const state = getState();
    if (state.reconnectTimeout) {
        clearTimeout(state.reconnectTimeout);
        setState({ reconnectTimeout: null });
    }
    if (state.sock) {
        try {
            state.sock.ev.removeAllListeners();
            await state.sock.ws.close();
        } catch (e) {
            // Ignore cleanup errors
        }
        setState({ sock: null });
    }
}

async function connectWhatsApp() {
    await cleanupSocket();
    
    logConnectionEvent('connecting', { action: 'init' });
    
    let authState, saveCreds;
    try {
        const authResult = await useMultiFileAuthState('./auth');
        authState = authResult.state;
        saveCreds = authResult.saveCreds;
        logConnectionEvent('auth_loaded', { success: true });
    } catch (error) {
        logConnectionError('auth_load_failed', error);
        throw error;
    }
    
    let version;
    try {
        const versionResult = await fetchLatestBaileysVersion();
        version = versionResult.version;
        logConnectionEvent('version_fetched', { version: version.join('.') });
    } catch (error) {
        logConnectionError('version_fetch_failed', error);
        // Use a fallback version
        version = [2, 2413, 1];
        logConnectionEvent('version_fallback', { version: version.join('.') });
    }
    
    logger.info(`Connecting with Baileys version: ${version.join('.')}`);
    
    const sock = makeWASocket({
        auth: authState,
        version,
        // Connection stability options
        connectTimeoutMs: 60000,
        keepAliveIntervalMs: 30000,
        retryRequestDelayMs: 2000,
        defaultQueryTimeoutMs: 60000,
        // Sync configuration - increase timeout to reduce "AwaitingInitialSync" warnings
        // on slower connections (like Raspberry Pi)
        syncFullHistory: false,  // Don't sync full message history (faster startup)
        // Use structured logger for Baileys internals
        // Note: Baileys may log "Timeout in AwaitingInitialSync" - this is a self-recovery
        // mechanism when sync takes too long, connection should still work
        logger: baileysLogger,
        // Mark as online when connected
        markOnlineOnConnect: true,
        // Generate high-quality links
        generateHighQualityLinkPreview: false,
    });
    
    setState({ sock });
    
    sock.ev.on('creds.update', async () => {
        try {
            await saveCreds();
            logConnectionEvent('creds_saved', { success: true });
        } catch (error) {
            logConnectionError('creds_save_failed', error);
        }
    });
    
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        const currentState = getState();
        
        // Log raw connection update for debugging
        logConnectionEvent('connection_update', {
            connection,
            hasQr: !!qr,
            hasLastDisconnect: !!lastDisconnect,
            statusCode: lastDisconnect?.error?.output?.statusCode,
        });
        
        if (qr) {
            setState({ qrCode: qr });
            qrcode.generate(qr, { small: true });
            logQrGenerated();
        }
        
        if (connection === 'open') {
            setState({ 
                connectionStatus: 'connected', 
                qrCode: null, 
                reconnectAttempts: 0 
            });
            logConnectionEvent('connected', {
                reconnectAttempts: currentState.reconnectAttempts,
            });
            logger.info('✅ Connected to WhatsApp!');
        }
        
        if (connection === 'close') {
            setState({ connectionStatus: 'disconnected' });
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const errorMessage = lastDisconnect?.error?.message;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            
            logConnectionEvent('disconnected', {
                statusCode,
                errorMessage,
                shouldReconnect,
                disconnectReason: getDisconnectReasonName(statusCode),
                error: lastDisconnect?.error ? formatError(lastDisconnect.error) : undefined,
            });
            
            if (shouldReconnect && currentState.reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
                const newAttempts = currentState.reconnectAttempts + 1;
                setState({ reconnectAttempts: newAttempts });
                const delay = getRetryDelay(newAttempts);
                logReconnectAttempt(newAttempts, MAX_RECONNECT_ATTEMPTS, delay);
                const timeout = setTimeout(connectWhatsApp, delay);
                setState({ reconnectTimeout: timeout });
            } else if (statusCode === DisconnectReason.loggedOut) {
                logger.warn('Logged out. Delete ./auth folder and restart to re-authenticate.');
            } else {
                logger.error({ attempts: currentState.reconnectAttempts }, 'Max reconnect attempts reached. Please restart the service.');
            }
        }
    });
    
    sock.ev.on('messages.upsert', (m) => {
        if (m.type === 'notify' && m.messages) {
            for (const message of m.messages) {
                logMessageReceived(message, {
                    messageCount: m.messages.length,
                    upsertType: m.type,
                });
            }
        }
    });
}

// Helper to get human-readable disconnect reason
function getDisconnectReasonName(code) {
    const reasons = {
        [DisconnectReason.badSession]: 'badSession',
        [DisconnectReason.connectionClosed]: 'connectionClosed',
        [DisconnectReason.connectionLost]: 'connectionLost',
        [DisconnectReason.connectionReplaced]: 'connectionReplaced',
        [DisconnectReason.loggedOut]: 'loggedOut',
        [DisconnectReason.restartRequired]: 'restartRequired',
        [DisconnectReason.timedOut]: 'timedOut',
    };
    return reasons[code] || `unknown(${code})`;
}

// Create and start the Express app
const app = createApp();

app.listen(PORT, () => {
    logger.info({ port: PORT }, `🚀 WhatsApp API server running on http://localhost:${PORT}`);
    logger.info(`Logs are being written to:`);
    logger.info(`  - All logs: ${LOG_FILE}`);
    logger.info(`  - Errors only: ${ERROR_LOG_FILE}`);
    logger.info('\nEndpoints:');
    logger.info('  GET  /health     - Check connection status');
    logger.info('  POST /send       - Send message { phone, message }');
    logger.info('  POST /send-group - Send to group { groupId, message }');
    logger.info('  GET  /groups     - List all groups\n');
    
    // Connect to WhatsApp
    connectWhatsApp();
});
