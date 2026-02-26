const express = require('express');
const { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const pino = require('pino');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

let sock = null;
let connectionStatus = 'disconnected';
let qrCode = null;
let reconnectAttempts = 0;
let reconnectTimeout = null;

// Exponential backoff configuration
const INITIAL_RETRY_DELAY = 3000;
const MAX_RETRY_DELAY = 60000;
const MAX_RECONNECT_ATTEMPTS = 50;

function getRetryDelay() {
    const delay = Math.min(INITIAL_RETRY_DELAY * Math.pow(1.5, reconnectAttempts), MAX_RETRY_DELAY);
    return delay + Math.random() * 1000; // Add jitter
}

async function cleanupSocket() {
    if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
    }
    if (sock) {
        try {
            sock.ev.removeAllListeners();
            await sock.ws.close();
        } catch (e) {
            // Ignore cleanup errors
        }
        sock = null;
    }
}

async function connectWhatsApp() {
    await cleanupSocket();
    
    const { state, saveCreds } = await useMultiFileAuthState('./auth');
    const { version } = await fetchLatestBaileysVersion();
    
    console.log(`[${new Date().toISOString()}] Connecting with Baileys version: ${version.join('.')}`);
    
    sock = makeWASocket({
        auth: state,
        version,
        // Connection stability options
        connectTimeoutMs: 60000,
        keepAliveIntervalMs: 30000,
        retryRequestDelayMs: 2000,
        defaultQueryTimeoutMs: 60000,
        // Use a proper logger instead of deprecated printQRInTerminal
        logger: pino({ level: 'warn' }),
        // Mark as online when connected
        markOnlineOnConnect: true,
        // Generate high-quality links
        generateHighQualityLinkPreview: false,
    });
    
    sock.ev.on('creds.update', saveCreds);
    
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            qrCode = qr;
            qrcode.generate(qr, { small: true });
            console.log('\n📱 Scan the QR code above with WhatsApp\n');
        }
        
        if (connection === 'open') {
            connectionStatus = 'connected';
            qrCode = null;
            reconnectAttempts = 0; // Reset on successful connection
            console.log(`[${new Date().toISOString()}] ✅ Connected to WhatsApp!`);
        }
        
        if (connection === 'close') {
            connectionStatus = 'disconnected';
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            
            console.log(`[${new Date().toISOString()}] Connection closed. Status: ${statusCode}, Reconnecting: ${shouldReconnect}`);
            
            if (shouldReconnect && reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
                reconnectAttempts++;
                const delay = getRetryDelay();
                console.log(`[${new Date().toISOString()}] Reconnect attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} in ${Math.round(delay/1000)}s`);
                reconnectTimeout = setTimeout(connectWhatsApp, delay);
            } else if (statusCode === DisconnectReason.loggedOut) {
                console.log('Logged out. Delete ./auth folder and restart to re-authenticate.');
            } else {
                console.log('Max reconnect attempts reached. Please restart the service.');
            }
        }
    });
    
    sock.ev.on('messages.upsert', (m) => {
        // Log incoming messages (optional, for debugging)
        if (m.type === 'notify') {
            console.log('📩 New message received');
        }
    });
}

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: connectionStatus,
        timestamp: new Date().toISOString(),
        qrPending: qrCode !== null,
        reconnectAttempts,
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
    
    if (connectionStatus !== 'connected') {
        return res.status(503).json({ 
            error: 'WhatsApp not connected',
            status: connectionStatus,
        });
    }
    
    try {
        // Format phone number: remove any non-digits, add @s.whatsapp.net
        const cleanPhone = phone.replace(/\D/g, '');
        const jid = `${cleanPhone}@s.whatsapp.net`;
        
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
    
    if (connectionStatus !== 'connected') {
        return res.status(503).json({ 
            error: 'WhatsApp not connected',
            status: connectionStatus,
        });
    }
    
    try {
        // Group JID format: groupId@g.us
        const jid = groupId.includes('@') ? groupId : `${groupId}@g.us`;
        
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

// List groups endpoint (useful for finding group IDs)
app.get('/groups', async (req, res) => {
    if (connectionStatus !== 'connected') {
        return res.status(503).json({ 
            error: 'WhatsApp not connected',
            status: connectionStatus,
        });
    }
    
    try {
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

// Start server
app.listen(PORT, () => {
    console.log(`\n🚀 WhatsApp API server running on http://localhost:${PORT}`);
    console.log('\nEndpoints:');
    console.log('  GET  /health     - Check connection status');
    console.log('  POST /send       - Send message { phone, message }');
    console.log('  POST /send-group - Send to group { groupId, message }');
    console.log('  GET  /groups     - List all groups\n');
    
    // Connect to WhatsApp
    connectWhatsApp();
});
