const express = require('express');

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
        
        if (!phone || !message) {
            return res.status(400).json({ 
                error: 'Missing required fields: phone, message' 
            });
        }
        
        if (getConnectionStatus() !== 'connected') {
            return res.status(503).json({ 
                error: 'WhatsApp not connected',
                status: getConnectionStatus(),
            });
        }
        
        try {
            const cleanPhone = formatPhoneNumber(phone);
            const jid = formatPhoneJid(phone);
            const sock = getSock();
            
            await sock.sendMessage(jid, { text: message });
            
            console.log(`✉️  Message sent to ${cleanPhone}`);
            
            res.json({ 
                success: true, 
                phone: cleanPhone,
                timestamp: new Date().toISOString(),
            });
        } catch (error) {
            console.error('Send error:', error);
            res.status(500).json({ 
                error: error.message,
                code: error.code || 'UNKNOWN',
            });
        }
    });

    // Send to group endpoint
    app.post('/send-group', async (req, res) => {
        const { groupId, message } = req.body;
        
        if (!groupId || !message) {
            return res.status(400).json({ 
                error: 'Missing required fields: groupId, message' 
            });
        }
        
        if (getConnectionStatus() !== 'connected') {
            return res.status(503).json({ 
                error: 'WhatsApp not connected',
                status: getConnectionStatus(),
            });
        }
        
        try {
            const jid = formatGroupJid(groupId);
            const sock = getSock();
            
            await sock.sendMessage(jid, { text: message });
            
            console.log(`✉️  Message sent to group ${groupId}`);
            
            res.json({ 
                success: true, 
                groupId,
                timestamp: new Date().toISOString(),
            });
        } catch (error) {
            console.error('Send error:', error);
            res.status(500).json({ 
                error: error.message,
                code: error.code || 'UNKNOWN',
            });
        }
    });

    // List groups endpoint
    app.get('/groups', async (req, res) => {
        if (getConnectionStatus() !== 'connected') {
            return res.status(503).json({ 
                error: 'WhatsApp not connected',
                status: getConnectionStatus(),
            });
        }
        
        try {
            const sock = getSock();
            const groups = await sock.groupFetchAllParticipating();
            const groupList = Object.values(groups).map(g => ({
                id: g.id,
                name: g.subject,
                participants: g.participants?.length || 0,
            }));
            
            res.json({ groups: groupList });
        } catch (error) {
            console.error('Groups fetch error:', error);
            res.status(500).json({ error: error.message });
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
