const { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const pino = require('pino');
const { 
    createApp, 
    getState, 
    setState, 
    getRetryDelay, 
    MAX_RECONNECT_ATTEMPTS 
} = require('./app');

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
    
    const { state: authState, saveCreds } = await useMultiFileAuthState('./auth');
    const { version } = await fetchLatestBaileysVersion();
    
    console.log(`[${new Date().toISOString()}] Connecting with Baileys version: ${version.join('.')}`);
    
    const sock = makeWASocket({
        auth: authState,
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
    
    setState({ sock });
    
    sock.ev.on('creds.update', saveCreds);
    
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        const currentState = getState();
        
        if (qr) {
            setState({ qrCode: qr });
            qrcode.generate(qr, { small: true });
            console.log('\n📱 Scan the QR code above with WhatsApp\n');
        }
        
        if (connection === 'open') {
            setState({ 
                connectionStatus: 'connected', 
                qrCode: null, 
                reconnectAttempts: 0 
            });
            console.log(`[${new Date().toISOString()}] ✅ Connected to WhatsApp!`);
        }
        
        if (connection === 'close') {
            setState({ connectionStatus: 'disconnected' });
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            
            console.log(`[${new Date().toISOString()}] Connection closed. Status: ${statusCode}, Reconnecting: ${shouldReconnect}`);
            
            if (shouldReconnect && currentState.reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
                const newAttempts = currentState.reconnectAttempts + 1;
                setState({ reconnectAttempts: newAttempts });
                const delay = getRetryDelay(newAttempts);
                console.log(`[${new Date().toISOString()}] Reconnect attempt ${newAttempts}/${MAX_RECONNECT_ATTEMPTS} in ${Math.round(delay/1000)}s`);
                const timeout = setTimeout(connectWhatsApp, delay);
                setState({ reconnectTimeout: timeout });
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

// Create and start the Express app
const app = createApp();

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
