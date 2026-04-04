const request = require('supertest');
const { createApp, resetState } = require('../src/whatsapp-server/app');

describe('API Endpoints', () => {
    let app;
    let mockSock;

    beforeEach(() => {
        resetState();
        mockSock = {
            sendMessage: jest.fn().mockResolvedValue({}),
            groupFetchAllParticipating: jest.fn().mockResolvedValue({
                'group1@g.us': {
                    id: 'group1@g.us',
                    subject: 'Test Group 1',
                    participants: [{ id: '1' }, { id: '2' }],
                },
                'group2@g.us': {
                    id: 'group2@g.us',
                    subject: 'Test Group 2',
                    participants: [{ id: '1' }],
                },
            }),
        };
    });

    describe('GET /health', () => {
        it('should return health status when disconnected', async () => {
            app = createApp({
                getConnectionStatus: () => 'disconnected',
                getQrCode: () => null,
                getReconnectAttempts: () => 0,
            });

            const res = await request(app).get('/health');
            
            expect(res.status).toBe(200);
            expect(res.body.status).toBe('disconnected');
            expect(res.body.qrPending).toBe(false);
            expect(res.body.reconnectAttempts).toBe(0);
            expect(res.body.maxReconnectAttempts).toBe(50);
            expect(res.body.timestamp).toBeDefined();
        });

        it('should return health status when connected', async () => {
            app = createApp({
                getConnectionStatus: () => 'connected',
                getQrCode: () => null,
                getReconnectAttempts: () => 0,
            });

            const res = await request(app).get('/health');
            
            expect(res.status).toBe(200);
            expect(res.body.status).toBe('connected');
        });

        it('should indicate QR pending when QR code exists', async () => {
            app = createApp({
                getConnectionStatus: () => 'disconnected',
                getQrCode: () => 'some-qr-code',
                getReconnectAttempts: () => 0,
            });

            const res = await request(app).get('/health');
            
            expect(res.status).toBe(200);
            expect(res.body.qrPending).toBe(true);
        });

        it('should show reconnect attempts', async () => {
            app = createApp({
                getConnectionStatus: () => 'disconnected',
                getQrCode: () => null,
                getReconnectAttempts: () => 5,
            });

            const res = await request(app).get('/health');
            
            expect(res.body.reconnectAttempts).toBe(5);
        });
    });

    describe('POST /send', () => {
        beforeEach(() => {
            app = createApp({
                getSock: () => mockSock,
                getConnectionStatus: () => 'connected',
                getQrCode: () => null,
                getReconnectAttempts: () => 0,
            });
        });

        it('should send message successfully', async () => {
            const res = await request(app)
                .post('/send')
                .send({ phone: '918886525500', message: 'Hello World' });
            
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.phone).toBe('918886525500');
            expect(res.body.timestamp).toBeDefined();
            expect(mockSock.sendMessage).toHaveBeenCalledWith(
                '918886525500@s.whatsapp.net',
                { text: 'Hello World' }
            );
        });

        it('should clean phone number before sending', async () => {
            const res = await request(app)
                .post('/send')
                .send({ phone: '+91-8886-525-500', message: 'Test' });
            
            expect(res.status).toBe(200);
            expect(res.body.phone).toBe('918886525500');
            expect(mockSock.sendMessage).toHaveBeenCalledWith(
                '918886525500@s.whatsapp.net',
                { text: 'Test' }
            );
        });

        it('should return 400 if phone is missing', async () => {
            const res = await request(app)
                .post('/send')
                .send({ message: 'Hello' });
            
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('Missing required fields');
        });

        it('should return 400 if message is missing', async () => {
            const res = await request(app)
                .post('/send')
                .send({ phone: '1234567890' });
            
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('Missing required fields');
        });

        it('should return 503 if not connected', async () => {
            app = createApp({
                getSock: () => mockSock,
                getConnectionStatus: () => 'disconnected',
                getQrCode: () => null,
                getReconnectAttempts: () => 0,
            });

            const res = await request(app)
                .post('/send')
                .send({ phone: '1234567890', message: 'Hello' });
            
            expect(res.status).toBe(503);
            expect(res.body.error).toBe('WhatsApp not connected');
            expect(res.body.status).toBe('disconnected');
        });

        it('should return 500 if sendMessage fails', async () => {
            mockSock.sendMessage.mockRejectedValue(new Error('Send failed'));

            const res = await request(app)
                .post('/send')
                .send({ phone: '1234567890', message: 'Hello' });
            
            expect(res.status).toBe(500);
            expect(res.body.error).toBe('Send failed');
            expect(res.body.code).toBe('UNKNOWN');
        });

        it('should include error code if available', async () => {
            const error = new Error('Rate limited');
            error.code = 'RATE_LIMIT';
            mockSock.sendMessage.mockRejectedValue(error);

            const res = await request(app)
                .post('/send')
                .send({ phone: '1234567890', message: 'Hello' });
            
            expect(res.status).toBe(500);
            expect(res.body.code).toBe('RATE_LIMIT');
        });
    });

    describe('POST /send-group', () => {
        beforeEach(() => {
            app = createApp({
                getSock: () => mockSock,
                getConnectionStatus: () => 'connected',
                getQrCode: () => null,
                getReconnectAttempts: () => 0,
            });
        });

        it('should send message to group successfully', async () => {
            const res = await request(app)
                .post('/send-group')
                .send({ groupId: '123456789', message: 'Hello Group' });
            
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.groupId).toBe('123456789');
            expect(mockSock.sendMessage).toHaveBeenCalledWith(
                '123456789@g.us',
                { text: 'Hello Group' }
            );
        });

        it('should not modify groupId if already has @ suffix', async () => {
            const res = await request(app)
                .post('/send-group')
                .send({ groupId: '123456789@g.us', message: 'Test' });
            
            expect(res.status).toBe(200);
            expect(mockSock.sendMessage).toHaveBeenCalledWith(
                '123456789@g.us',
                { text: 'Test' }
            );
        });

        it('should return 400 if groupId is missing', async () => {
            const res = await request(app)
                .post('/send-group')
                .send({ message: 'Hello' });
            
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('Missing required fields');
        });

        it('should return 400 if message is missing', async () => {
            const res = await request(app)
                .post('/send-group')
                .send({ groupId: '123456789' });
            
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('Missing required fields');
        });

        it('should return 503 if not connected', async () => {
            app = createApp({
                getSock: () => mockSock,
                getConnectionStatus: () => 'disconnected',
                getQrCode: () => null,
                getReconnectAttempts: () => 0,
            });

            const res = await request(app)
                .post('/send-group')
                .send({ groupId: '123456789', message: 'Hello' });
            
            expect(res.status).toBe(503);
            expect(res.body.error).toBe('WhatsApp not connected');
        });

        it('should return 500 if sendMessage fails', async () => {
            mockSock.sendMessage.mockRejectedValue(new Error('Group send failed'));

            const res = await request(app)
                .post('/send-group')
                .send({ groupId: '123456789', message: 'Hello' });
            
            expect(res.status).toBe(500);
            expect(res.body.error).toBe('Group send failed');
        });
    });

    describe('GET /groups', () => {
        beforeEach(() => {
            app = createApp({
                getSock: () => mockSock,
                getConnectionStatus: () => 'connected',
                getQrCode: () => null,
                getReconnectAttempts: () => 0,
            });
        });

        it('should return list of groups', async () => {
            const res = await request(app).get('/groups');
            
            expect(res.status).toBe(200);
            expect(res.body.groups).toHaveLength(2);
            expect(res.body.groups[0]).toEqual({
                id: 'group1@g.us',
                name: 'Test Group 1',
                participants: 2,
            });
            expect(res.body.groups[1]).toEqual({
                id: 'group2@g.us',
                name: 'Test Group 2',
                participants: 1,
            });
        });

        it('should return 503 if not connected', async () => {
            app = createApp({
                getSock: () => mockSock,
                getConnectionStatus: () => 'disconnected',
                getQrCode: () => null,
                getReconnectAttempts: () => 0,
            });

            const res = await request(app).get('/groups');
            
            expect(res.status).toBe(503);
            expect(res.body.error).toBe('WhatsApp not connected');
        });

        it('should return 500 if groupFetchAllParticipating fails', async () => {
            mockSock.groupFetchAllParticipating.mockRejectedValue(
                new Error('Fetch failed')
            );

            const res = await request(app).get('/groups');
            
            expect(res.status).toBe(500);
            expect(res.body.error).toBe('Fetch failed');
        });

        it('should handle groups with no participants', async () => {
            mockSock.groupFetchAllParticipating.mockResolvedValue({
                'group1@g.us': {
                    id: 'group1@g.us',
                    subject: 'Empty Group',
                    // No participants field
                },
            });

            const res = await request(app).get('/groups');
            
            expect(res.status).toBe(200);
            expect(res.body.groups[0].participants).toBe(0);
        });
    });
});
