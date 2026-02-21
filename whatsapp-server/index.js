const express = require('express');
const { makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

let sock = null;
let connectionStatus = 'disconnected';
let qrCode = null;

async function connectWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('./auth');
    
    sock = makeWASocket({
        auth: state,
        printQRInTerminal: true,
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
            console.log('✅ Connected to WhatsApp!');
        }
        
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            connectionStatus = 'disconnected';
            
            console.log('Connection closed. Reconnecting:', shouldReconnect);
            
            if (shouldReconnect) {
                setTimeout(connectWhatsApp, 3000);
            } else {
                console.log('Logged out. Delete ./auth folder and restart to re-authenticate.');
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
