const request = require('supertest');
const {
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
} = require('../src/whatsapp-server/app');

describe('Utility Functions', () => {
    describe('formatPhoneNumber', () => {
        it('should remove non-digit characters from phone number', () => {
            expect(formatPhoneNumber('+1 (555) 123-4567')).toBe('15551234567');
            expect(formatPhoneNumber('918886525500')).toBe('918886525500');
            expect(formatPhoneNumber('+91-8886-525-500')).toBe('918886525500');
        });

        it('should handle already clean phone numbers', () => {
            expect(formatPhoneNumber('1234567890')).toBe('1234567890');
        });

        it('should handle empty string', () => {
            expect(formatPhoneNumber('')).toBe('');
        });
    });

    describe('formatPhoneJid', () => {
        it('should format phone number to WhatsApp JID', () => {
            expect(formatPhoneJid('918886525500')).toBe('918886525500@s.whatsapp.net');
            expect(formatPhoneJid('+91-8886-525-500')).toBe('918886525500@s.whatsapp.net');
        });
    });

    describe('formatGroupJid', () => {
        it('should add @g.us suffix if not present', () => {
            expect(formatGroupJid('123456789')).toBe('123456789@g.us');
        });

        it('should not modify if already has @ suffix', () => {
            expect(formatGroupJid('123456789@g.us')).toBe('123456789@g.us');
            expect(formatGroupJid('123456789@broadcast')).toBe('123456789@broadcast');
        });
    });

    describe('getRetryDelay', () => {
        it('should return initial delay for first attempt', () => {
            const delay = getRetryDelay(0);
            // Should be between INITIAL_RETRY_DELAY and INITIAL_RETRY_DELAY + 1000 (jitter)
            expect(delay).toBeGreaterThanOrEqual(INITIAL_RETRY_DELAY);
            expect(delay).toBeLessThan(INITIAL_RETRY_DELAY + 1000);
        });

        it('should increase delay with exponential backoff', () => {
            const delay0 = getRetryDelay(0);
            const delay5 = getRetryDelay(5);
            expect(delay5).toBeGreaterThan(delay0);
        });

        it('should cap delay at MAX_RETRY_DELAY', () => {
            const delay = getRetryDelay(100); // Very high attempt number
            expect(delay).toBeLessThanOrEqual(MAX_RETRY_DELAY + 1000); // +1000 for jitter
        });
    });
});

describe('State Management', () => {
    beforeEach(() => {
        resetState();
    });

    it('should return initial state', () => {
        const state = getState();
        expect(state.connectionStatus).toBe('disconnected');
        expect(state.sock).toBeNull();
        expect(state.qrCode).toBeNull();
        expect(state.reconnectAttempts).toBe(0);
    });

    it('should update state partially', () => {
        setState({ connectionStatus: 'connected' });
        const state = getState();
        expect(state.connectionStatus).toBe('connected');
        expect(state.reconnectAttempts).toBe(0); // Other fields unchanged
    });

    it('should reset state', () => {
        setState({ connectionStatus: 'connected', reconnectAttempts: 5 });
        resetState();
        const state = getState();
        expect(state.connectionStatus).toBe('disconnected');
        expect(state.reconnectAttempts).toBe(0);
    });
});

describe('Constants', () => {
    it('should have correct backoff configuration', () => {
        expect(INITIAL_RETRY_DELAY).toBe(3000);
        expect(MAX_RETRY_DELAY).toBe(60000);
        expect(MAX_RECONNECT_ATTEMPTS).toBe(50);
    });
});
