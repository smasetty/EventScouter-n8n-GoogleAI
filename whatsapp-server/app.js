const express = require('express');
const {
    logger,
    apiLogger,
    requestLoggerMiddleware,
    logMessageSend,
    logMessageSendSuccess,
    logMessageSendError,
    formatError,
    generateRequestId,
} = require('./logger');

// Exponential backoff configuration
const INITIAL_RETRY_DELAY = 3000;
const MAX_RETRY_DELAY = 60000;
const MAX_RECONNECT_ATTEMPTS = 50;

// State management - exportable for testing
let state = {
    sock: null,
    connectionStatus: 'disconnected',
    qrCode: null,
    reconnectAttempts: 0,
    reconnectTimeout: null,
};

function getState() {
    return state;
}

function setState(newState) {
    state = { ...state, ...newState };
}

function resetState() {
    state = {
        sock: null,
        connectionStatus: 'disconnected',
        qrCode: null,
        reconnectAttempts: 0,
        reconnectTimeout: null,
    };
}

function getRetryDelay(attempts = state.reconnectAttempts) {
    const delay = Math.min(INITIAL_RETRY_DELAY * Math.pow(1.5, attempts), MAX_RETRY_DELAY);
    return delay + Math.random() * 1000; // Add jitter
}

function formatPhoneNumber(phone) {
    return phone.replace(/\D/g, '');
}

function formatGroupJid(groupId) {
    return groupId.includes('@') ? groupId : `${groupId}@g.us`;
}

function formatPhoneJid(phone) {
    const cleanPhone = formatPhoneNumber(phone);
    return `${cleanPhone}@s.whatsapp.net`;
}

// Create Express app
function createApp(dependencies = {}) {
    const app = express();
    app.use(express.json());
    
    // Add request logging middleware (skip in test mode)
    if (process.env.NODE_ENV !== 'test') {
        app.use(requestLoggerMiddleware);
    }

    // Allow dependency injection for testing
    const getSock = dependencies.getSock || (() => state.sock);
    const getConnectionStatus = dependencies.getConnectionStatus || (() => state.connectionStatus);
    const getQrCode = dependencies.getQrCode || (() => state.qrCode);
    const getReconnectAttempts = dependencies.getReconnectAttempts || (() => state.reconnectAttempts);

    // Health check endpoint
    app.get('/health', (req, res) => {
        res.json({
            status: getConnectionStatus(),
            timestamp: new Date().toISOString(),
            qrPending: getQrCode() !== null,
            reconnectAttempts: getReconnectAttempts(),
            maxReconnectAttempts: MAX_RECONNECT_ATTEMPTS,
        });
    });

    // Send message endpoint
    app.post('/send', async (req, res) => {
        const { phone, message } = req.body;
        const requestId = req.requestId || generateRequestId();
        const startTime = Date.now();
        
        if (!phone || !message) {
            apiLogger.warn({ requestId, phone: !!phone, message: !!message }, 'Missing required fields');
            return res.status(400).json({ 
                error: 'Missing required fields: phone, message',
                requestId,
            });
        }
        
        const connectionStatus = getConnectionStatus();
        if (connectionStatus !== 'connected') {
            apiLogger.warn({ requestId, status: connectionStatus }, 'Send attempted while disconnected');
            return res.status(503).json({ 
                error: 'WhatsApp not connected',
                status: connectionStatus,
                requestId,
            });
        }
        
        const cleanPhone = formatPhoneNumber(phone);
        const jid = formatPhoneJid(phone);
        
        // Log the send attempt
        logMessageSend('direct', cleanPhone, { 
            requestId, 
            messageLength: message.length 
        });
        
        try {
            const sock = getSock();
            
            // Log detailed socket state before sending
            apiLogger.debug({
                requestId,
                socketState: sock?.ws?.readyState,
                hasUser: !!sock?.user,
            }, 'Socket state before send');
            
            const result = await sock.sendMessage(jid, { text: message });
            
            logMessageSendSuccess('direct', cleanPhone, requestId, {
                startTime,
                messageId: result?.key?.id,
            });
            
            res.json({ 
                success: true, 
                phone: cleanPhone,
                timestamp: new Date().toISOString(),
                requestId,
                messageId: result?.key?.id,
            });
        } catch (error) {
            logMessageSendError('direct', cleanPhone, requestId, error, { startTime });
            
            res.status(500).json({ 
                error: error.message,
                code: error.code || 'UNKNOWN',
                requestId,
                details: formatError(error),
            });
        }
    });

    // Send to group endpoint
    app.post('/send-group', async (req, res) => {
        const { groupId, message } = req.body;
        const requestId = req.requestId || generateRequestId();
        const startTime = Date.now();
        
        if (!groupId || !message) {
            apiLogger.warn({ requestId, groupId: !!groupId, message: !!message }, 'Missing required fields');
            return res.status(400).json({ 
                error: 'Missing required fields: groupId, message',
                requestId,
            });
        }
        
        const connectionStatus = getConnectionStatus();
        if (connectionStatus !== 'connected') {
            apiLogger.warn({ requestId, status: connectionStatus }, 'Group send attempted while disconnected');
            return res.status(503).json({ 
                error: 'WhatsApp not connected',
                status: connectionStatus,
                requestId,
            });
        }
        
        const jid = formatGroupJid(groupId);
        
        // Log the send attempt
        logMessageSend('group', groupId, { 
            requestId, 
            messageLength: message.length 
        });
        
        try {
            const sock = getSock();
            
            // Log detailed socket state before sending
            apiLogger.debug({
                requestId,
                socketState: sock?.ws?.readyState,
                hasUser: !!sock?.user,
            }, 'Socket state before group send');
            
            const result = await sock.sendMessage(jid, { text: message });
            
            logMessageSendSuccess('group', groupId, requestId, {
                startTime,
                messageId: result?.key?.id,
            });
            
            res.json({ 
                success: true, 
                groupId,
                timestamp: new Date().toISOString(),
                requestId,
                messageId: result?.key?.id,
            });
        } catch (error) {
            logMessageSendError('group', groupId, requestId, error, { startTime });
            
            res.status(500).json({ 
                error: error.message,
                code: error.code || 'UNKNOWN',
                requestId,
                details: formatError(error),
            });
        }
    });

    // List groups endpoint
    app.get('/groups', async (req, res) => {
        const requestId = req.requestId || generateRequestId();
        const startTime = Date.now();
        
        const connectionStatus = getConnectionStatus();
        if (connectionStatus !== 'connected') {
            apiLogger.warn({ requestId, status: connectionStatus }, 'Groups fetch attempted while disconnected');
            return res.status(503).json({ 
                error: 'WhatsApp not connected',
                status: connectionStatus,
                requestId,
            });
        }
        
        try {
            const sock = getSock();
            apiLogger.debug({ requestId }, 'Fetching groups');
            
            const groups = await sock.groupFetchAllParticipating();
            const groupList = Object.values(groups).map(g => ({
                id: g.id,
                name: g.subject,
                participants: g.participants?.length || 0,
            }));
            
            const duration = Date.now() - startTime;
            apiLogger.info({ 
                requestId, 
                groupCount: groupList.length, 
                durationMs: duration 
            }, `Fetched ${groupList.length} groups in ${duration}ms`);
            
            res.json({ groups: groupList, requestId });
        } catch (error) {
            const duration = Date.now() - startTime;
            apiLogger.error({
                requestId,
                durationMs: duration,
                error: formatError(error),
            }, `Groups fetch failed: ${error.message}`);
            
            res.status(500).json({ 
                error: error.message,
                requestId,
                details: formatError(error),
            });
        }
    });

    return app;
}

module.exports = {
    createApp,
    getState,
    setState,
    resetState,
    getRetryDelay,
    formatPhoneNumber,
    formatGroupJid,
    formatPhoneJid,
    INITIAL_RETRY_DELAY,
    MAX_RETRY_DELAY,
    MAX_RECONNECT_ATTEMPTS,
};
