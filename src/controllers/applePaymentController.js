const appleStore = require('../utils/appleStore');
const orderRepository = require('../repositories/orderRepository'); // Reuse existing repo
const userRepository = require('../repositories/userRepository');
const jwt = require('jsonwebtoken');
const Content = require('../models/content/content');

exports.verifyPurchase = async (req, res) => {
    try {
        const {
            transactionId,
            originalTransactionId, // Optional, can be derived
            productId,
            content_id,
            playlist_id,
            amount,
            currency,
            isSandbox
        } = req.body;

        const uuid = req.headers["uuid"];
        if (!uuid) return res.status(401).json({ status: false, message: "Unauthorized" });

        const user = await userRepository.findUserByUUID(uuid);
        if (!user) return res.status(404).json({ status: false, message: "User not found" });

        // 1. Verify with Apple
        // We fetch the history for the original transaction ID to verify it exists and is valid.
        // If client didn't send originalTransactionId, we assume transactionId is it or we use it.
        const searchId = originalTransactionId || transactionId;

        // Note: In StoreKit 2, you typically send the 'originalTransactionId' to checks history.
        const history = await appleStore.getTransactionHistory(searchId, isSandbox);

        if (!history || !history.signedTransactions || history.signedTransactions.length === 0) {
            return res.status(400).json({ status: false, message: "Transaction not found in Apple records" });
        }

        // 2. Decode the latest transaction to verify details
        // The history contains a list of signed transactions. We want the one matching our transactionId or the latest.
        const latestSignedTx = history.signedTransactions[0]; // Apple returns most recent first usually? Check docs.
        // Actually Apple docs say: "The transactions are sorted in descending order by revocationDate, then expiresDate, then webOrderLineItemId, then purchaseDate, then originalPurchaseDate."

        const decodedTx = jwt.decode(latestSignedTx);

        if (!decodedTx) {
            return res.status(500).json({ status: false, message: "Failed to decode Apple transaction" });
        }

        // Verify bundle ID matches
        if (decodedTx.bundleId !== process.env.APPLE_BUNDLE_ID) {
            // Only if we are strict, but highly recommended
            // console.warn('Bundle ID mismatch:', decodedTx.bundleId);
        }

        // Verify/resolve product and content mapping from DB
        let resolvedContentId = content_id || null;
        if (!productId && !resolvedContentId) {
            return res.status(400).json({ status: false, message: "productId or content_id required" });
        }

        let contentRow = null;
        if (productId) {
            contentRow = await Content.findOne({
                where: { product_id: productId },
                attributes: ['content_id', 'product_id']
            });
            if (!contentRow) {
                return res.status(404).json({ status: false, message: "Product not found" });
            }
            if (resolvedContentId && Number(resolvedContentId) !== Number(contentRow.content_id)) {
                return res.status(400).json({ status: false, message: "content_id does not match productId" });
            }
            resolvedContentId = contentRow.content_id;
        } else if (resolvedContentId) {
            contentRow = await Content.findOne({
                where: { content_id: resolvedContentId },
                attributes: ['content_id', 'product_id']
            });
            if (!contentRow) {
                return res.status(404).json({ status: false, message: "Content not found" });
            }
        }

        if (decodedTx.productId && contentRow && decodedTx.productId !== contentRow.product_id) {
            return res.status(400).json({ status: false, message: "Product ID in Apple receipt does not match our records" });
        }

        const origTxId = decodedTx.originalTransactionId || originalTransactionId || transactionId;
        if (!origTxId) {
            return res.status(400).json({ status: false, message: "originalTransactionId is required" });
        }

        const foundOrderRes = await orderRepository.findOrderByAppleOriginalTransactionId(origTxId);
        if (foundOrderRes.ok && foundOrderRes.order) {
            const existing = foundOrderRes.order;
            if (existing.uuid && existing.uuid !== uuid) {
                return res.status(409).json({ status: false, message: "Transaction belongs to another user" });
            }
            return res.json({ status: true, message: "Already verified", data: { order_id: existing.order_id, apple_original_transaction_id: origTxId } });
        }

        // Create generic internal order
        const { order } = await orderRepository.createOrder(
            user.user_id,
            uuid,
            resolvedContentId || null,
            playlist_id || null,
            amount || 0,
            currency || 'USD'
        );

        await orderRepository.updateAppleOriginalTransactionId(order.order_id, origTxId);

        // Mark as successful
        await orderRepository.updateOrderStatus(order.order_id, 'successful');

        let expiryMs = null;
        if (decodedTx.expiresDate) expiryMs = Number(decodedTx.expiresDate);
        if (!expiryMs && decodedTx.expiresDateMs) expiryMs = Number(decodedTx.expiresDateMs);
        if (!expiryMs && decodedTx.expiresDateMillis) expiryMs = Number(decodedTx.expiresDateMillis);
        let subscriptionTill = null;
        if (expiryMs && Number.isFinite(expiryMs) && expiryMs > 0) {
            subscriptionTill = new Date(expiryMs);
        } else {
            subscriptionTill = new Date();
            subscriptionTill.setDate(subscriptionTill.getDate() + 30);
        }

        const existingSubRes = await orderRepository.findSubscription(
            user.user_id,
            resolvedContentId || null,
            playlist_id || null
        );
        if (existingSubRes.ok && existingSubRes.sub) {
            const currentTill = existingSubRes.sub.subscription_till ? new Date(existingSubRes.sub.subscription_till) : null;
            const newTill = currentTill && currentTill > subscriptionTill ? currentTill : subscriptionTill;
            await orderRepository.updateSubscriptionTill(existingSubRes.sub.subscription_id, newTill);
        } else {
            await orderRepository.createSubscription(
                user.user_id,
                uuid,
                resolvedContentId || null,
                playlist_id || null,
                subscriptionTill
            );
        }

        return res.json({
            status: true,
            message: "Apple purchase verified and content unlocked",
            data: {
                order_id: order.order_id,
                apple_original_transaction_id: origTxId,
                subscription_till: subscriptionTill
            }
        });

    } catch (error) {
        console.error("Apple Verification Error:", error);
        return res.status(500).json({ status: false, error: error.message });
    }
};

exports.getAppleSubscriptionStatus = async (req, res) => {
    try {
        const uuid = req.headers["uuid"];
        if (!uuid) return res.status(401).json({ status: false, message: "Unauthorized" });
        const { originalTransactionId, isSandbox } = req.query;
        if (!originalTransactionId) return res.status(400).json({ status: false, message: "originalTransactionId is required" });
        const status = await appleStore.getSubscriptionStatus(originalTransactionId, isSandbox === 'true');
        return res.json({ status: true, data: status });
    } catch (error) {
        return res.status(500).json({ status: false, error: error.message });
    }
};

exports.restorePurchase = async (req, res) => {
    try {
        const { originalTransactionId, productId, content_id, playlist_id, isSandbox } = req.body;
        const uuid = req.headers["uuid"];
        if (!uuid) return res.status(401).json({ status: false, message: "Unauthorized" });
        if (!originalTransactionId) return res.status(400).json({ status: false, message: "originalTransactionId is required" });
        const user = await userRepository.findUserByUUID(uuid);
        if (!user) return res.status(404).json({ status: false, message: "User not found" });
        const history = await appleStore.getTransactionHistory(originalTransactionId, isSandbox);
        if (!history || !history.signedTransactions || history.signedTransactions.length === 0) {
            return res.status(404).json({ status: false, message: "No transactions found" });
        }
        const latestSignedTx = history.signedTransactions[0];
        const decodedTx = jwt.decode(latestSignedTx);
        if (!decodedTx) return res.status(500).json({ status: false, message: "Failed to decode Apple transaction" });
        let resolvedContentId = content_id || null;
        let contentRow = null;
        if (productId) {
            contentRow = await Content.findOne({ where: { product_id: productId }, attributes: ['content_id', 'product_id'] });
            if (!contentRow) return res.status(404).json({ status: false, message: "Product not found" });
            resolvedContentId = contentRow.content_id;
        } else if (resolvedContentId) {
            contentRow = await Content.findOne({ where: { content_id: resolvedContentId }, attributes: ['content_id', 'product_id'] });
            if (!contentRow) return res.status(404).json({ status: false, message: "Content not found" });
        }
        const origTxId = decodedTx.originalTransactionId || originalTransactionId;
        const foundOrderRes = await orderRepository.findOrderByAppleOriginalTransactionId(origTxId);
        let orderId = null;
        if (foundOrderRes.ok && foundOrderRes.order) {
            const existing = foundOrderRes.order;
            if (existing.uuid && existing.uuid !== uuid) {
                return res.status(409).json({ status: false, message: "Transaction belongs to another user" });
            }
            orderId = existing.order_id;
        } else {
            const created = await orderRepository.createOrder(
                user.user_id,
                uuid,
                resolvedContentId || null,
                playlist_id || null,
                0,
                'USD'
            );
            orderId = created.order.order_id;
            await orderRepository.updateAppleOriginalTransactionId(orderId, origTxId);
            await orderRepository.updateOrderStatus(orderId, 'successful');
        }
        let expiryMs = null;
        if (decodedTx.expiresDate) expiryMs = Number(decodedTx.expiresDate);
        if (!expiryMs && decodedTx.expiresDateMs) expiryMs = Number(decodedTx.expiresDateMs);
        if (!expiryMs && decodedTx.expiresDateMillis) expiryMs = Number(decodedTx.expiresDateMillis);
        let subscriptionTill = null;
        if (expiryMs && Number.isFinite(expiryMs) && expiryMs > 0) {
            subscriptionTill = new Date(expiryMs);
        } else {
            subscriptionTill = new Date();
            subscriptionTill.setDate(subscriptionTill.getDate() + 30);
        }
        const existingSubRes = await orderRepository.findSubscription(
            user.user_id,
            resolvedContentId || null,
            playlist_id || null
        );
        if (existingSubRes.ok && existingSubRes.sub) {
            const currentTill = existingSubRes.sub.subscription_till ? new Date(existingSubRes.sub.subscription_till) : null;
            const newTill = currentTill && currentTill > subscriptionTill ? currentTill : subscriptionTill;
            await orderRepository.updateSubscriptionTill(existingSubRes.sub.subscription_id, newTill);
        } else {
            await orderRepository.createSubscription(
                user.user_id,
                uuid,
                resolvedContentId || null,
                playlist_id || null,
                subscriptionTill
            );
        }
        return res.json({ status: true, data: { order_id: orderId, apple_original_transaction_id: origTxId, subscription_till: subscriptionTill } });
    } catch (error) {
        return res.status(500).json({ status: false, error: error.message });
    }
};

exports.handleServerNotification = async (req, res) => {
    try {
        const { signedPayload } = req.body || {};
        if (!signedPayload) {
            return res.status(400).json({ status: false, message: "signedPayload required" });
        }
        const payload = jwt.decode(signedPayload);
        if (!payload) return res.status(400).json({ status: false, message: "Invalid payload" });
        const notificationType = payload.notificationType;
        const txJws = payload.data && payload.data.signedTransactionInfo ? payload.data.signedTransactionInfo : null;
        let decodedTx = null;
        if (txJws) decodedTx = jwt.decode(txJws);
        const origTxId = decodedTx && decodedTx.originalTransactionId ? decodedTx.originalTransactionId : (payload.data && payload.data.originalTransactionId ? payload.data.originalTransactionId : null);
        if (!origTxId) {
            return res.status(202).json({ status: true, message: "No originalTransactionId in notification" });
        }
        let newStatus = null;
        if (notificationType === 'DID_RENEW') newStatus = 'successful';
        else if (notificationType === 'GRACE_PERIOD') newStatus = 'processing';
        else if (notificationType === 'EXPIRED') newStatus = 'cancelled';
        else if (notificationType === 'DID_FAIL_TO_RENEW') newStatus = 'failed';
        if (newStatus) {
            await orderRepository.updateOrderStatusByAppleOriginalTransactionId(origTxId, newStatus);
        }
        if (decodedTx) {
            let expiryMs = null;
            if (decodedTx.expiresDate) expiryMs = Number(decodedTx.expiresDate);
            if (!expiryMs && decodedTx.expiresDateMs) expiryMs = Number(decodedTx.expiresDateMs);
            if (!expiryMs && decodedTx.expiresDateMillis) expiryMs = Number(decodedTx.expiresDateMillis);
            if (expiryMs && Number.isFinite(expiryMs) && expiryMs > 0) {
                const orderRes = await orderRepository.findOrderByAppleOriginalTransactionId(origTxId);
                if (orderRes.ok && orderRes.order) {
                    const o = orderRes.order;
                    const till = new Date(expiryMs);
                    const subRes = await orderRepository.findSubscription(o.user_id, o.content_id || null, o.playlist_id || null);
                    if (subRes.ok && subRes.sub) {
                        const currentTill = subRes.sub.subscription_till ? new Date(subRes.sub.subscription_till) : null;
                        const newTill = currentTill && currentTill > till ? currentTill : till;
                        await orderRepository.updateSubscriptionTill(subRes.sub.subscription_id, newTill);
                    }
                }
            }
        }
        return res.json({ status: true });
    } catch (error) {
        return res.status(500).json({ status: false, error: error.message });
    }
};
