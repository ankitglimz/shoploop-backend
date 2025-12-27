const jwt = require('jsonwebtoken');
const axios = require('axios');
const fs = require('fs');

/**
 * Generate a signed JWT for App Store Server API
 * @returns {string} The signed JWT
 */
const path = require('path');

/**
 * Generate a signed JWT for App Store Server API
 * @returns {string} The signed JWT
 */
function generateToken() {
    const issuerId = process.env.APPLE_ISSUER_ID;
    const keyId = process.env.APPLE_KEY_ID;
    const bundleId = process.env.APPLE_BUNDLE_ID;

    let privateKey = process.env.APPLE_PRIVATE_KEY;

    if (!privateKey) {
        // Try to read from file
        const keyPath = path.join(__dirname, '../config/SubscriptionKey_X6NWNSZJYA.p8');
        try {
            if (fs.existsSync(keyPath)) {
                privateKey = fs.readFileSync(keyPath, 'utf8');
            }
        } catch (err) {
            console.error('Error reading Apple Private Key file:', err.message);
        }
    } else {
        // Handle newlines if from env
        privateKey = privateKey.replace(/\\n/g, '\n');
    }

    if (!issuerId || !keyId || !privateKey || !bundleId) {
        throw new Error('Missing Apple IAP configuration (ISSUER_ID, KEY_ID, PRIVATE_KEY, BUNDLE_ID)');
    }

    const payload = {
        iss: issuerId,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 1200, // 20 minutes
        aud: 'appstoreconnect-v1',
        bid: bundleId
    };

    const token = jwt.sign(payload, privateKey, {
        algorithm: 'ES256',
        header: {
            alg: 'ES256',
            kid: keyId,
            typ: 'JWT'
        }
    });

    return token;
}

/**
 * Get Transaction History for an original transaction ID
 * @param {string} originalTransactionId 
 * @param {boolean} isSandbox Defaults to false (Production)
 */
async function getTransactionHistory(originalTransactionId, isSandbox = false) {
    const token = generateToken();
    const baseUrl = isSandbox
        ? 'https://api.storekit-sandbox.itunes.apple.com'
        : 'https://api.storekit.itunes.apple.com';

    const url = `${baseUrl}/inApps/v1/history/${originalTransactionId}`;

    try {
        const response = await axios.get(url, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        return response.data;
    } catch (error) {
        console.error('Error fetching transaction history from Apple:', error.response?.data || error.message);
        throw error;
    }
}

/**
 * Get All Subscription Statuses
 * @param {string} originalTransactionId
 * @param {boolean} isSandbox
 */
async function getSubscriptionStatus(originalTransactionId, isSandbox = false) {
    const token = generateToken();
    const baseUrl = isSandbox
        ? 'https://api.storekit-sandbox.itunes.apple.com'
        : 'https://api.storekit.itunes.apple.com';

    const url = `${baseUrl}/inApps/v1/subscriptions/${originalTransactionId}`;

    try {
        const response = await axios.get(url, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        return response.data;
    } catch (error) {
        console.error('Error fetching subscription status from Apple:', error.response?.data || error.message);
        throw error;
    }
}

module.exports = {
    generateToken,
    getTransactionHistory,
    getSubscriptionStatus
};
