const userRepository = require("../repositories/userRepository");
const walletRepository = require("../repositories/walletRepository");
const PriceList = require("../models/price/priceList");
const PlaylistDetails = require("../models/playlist/playlist_details");
const UserSubscription = require("../models/subscription/subscription");
const { Op } = require("sequelize");

exports.ensureAccount = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { currency = "INR" } = req.body || {};
    const user = await userRepository.findUserByUUID(uuid);
    if (!user) return res.status(404).json({ status: false, message: "User not found" });

    const account = await walletRepository.findOrCreateAccount(user.user_id, uuid, currency);
    return res.json({ status: true, data: { wallet_account_id: account.wallet_account_id, currency: account.currency, balance_cents: account.balance_cents, status: account.status } });
  } catch (e) {
    return res.status(500).json({ status: false, error: e.message });
  }
};

exports.getBalance = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { currency = "INR" } = req.query;
    const account = await walletRepository.getAccountByUuid(uuid, currency);
    const balance_cents = account ? account.balance_cents : 0;
    const status = account ? account.status : "active";
    const wallet_account_id = account ? account.wallet_account_id : null;
    return res.json({ status: true, data: { wallet_account_id, currency: currency || "INR", balance_cents, status } });
  } catch (e) {
    return res.status(500).json({ status: false, error: e.message });
  }
};

exports.credit = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const user = await userRepository.findUserByUUID(uuid);
    if (!user) return res.status(404).json({ status: false, message: "User not found" });

    const idempotencyKey = req.get("Idempotency-Key") || null;
    const { amount_cents, currency = "INR", ref_type = null, ref_id = null } = req.body || {};

    const amt = parseInt(amount_cents, 10);
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ status: false, message: "amount_cents must be a positive integer" });
    }

    const result = await walletRepository.credit({
      user_id: user.user_id,
      uuid,
      amount_cents: amt,
      currency,
      idempotencyKey,
      ref_type,
      ref_id,
    });

    return res.json({ status: true, data: { balance_cents: result.balance_cents, transaction: result.transaction } });
  } catch (e) {
    return res.status(500).json({ status: false, error: e.message });
  }
};

exports.debit = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const user = await userRepository.findUserByUUID(uuid);
    if (!user) return res.status(404).json({ status: false, message: "User not found" });

    const idempotencyKey = req.get("Idempotency-Key") || null;
    const { amount_cents, currency = "INR", ref_type = null, ref_id = null } = req.body || {};

    const amt = parseInt(amount_cents, 10);
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ status: false, message: "amount_cents must be a positive integer" });
    }

    const result = await walletRepository.debit({
      user_id: user.user_id,
      uuid,
      amount_cents: amt,
      currency,
      idempotencyKey,
      ref_type,
      ref_id,
    });

    if (result.insufficient) {
      return res.status(400).json({ status: false, message: "Insufficient funds", data: { balance_cents: result.balance_cents, transaction: result.transaction } });
    }

    return res.json({ status: true, data: { balance_cents: result.balance_cents, transaction: result.transaction } });
  } catch (e) {
    return res.status(500).json({ status: false, error: e.message });
  }
};

exports.purchase = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const user = await userRepository.findUserByUUID(uuid);
    if (!user) return res.status(404).json({ status: false, message: "User not found" });

    const { content_id = null, playlist_id = null, currency = "INR" } = req.body || {};
    if ((!content_id && !playlist_id) || (content_id && playlist_id)) {
      return res.status(400).json({ status: false, message: "Provide either content_id or playlist_id" });
    }

    const { user_id } = user;

    let amount_cents = 0;
    let contentIds = [];

    if (content_id) {
      const now = new Date();
      const existing = await UserSubscription.findOne({
        where: {
          uuid,
          content_id,
          playlist_id: null,
          subscription_till: { [Op.gte]: now },
        },
      });
      if (existing) {
        return res.json({ status: true, message: "Already purchased", purchased: true });
      }

      const priceRow = await PriceList.findOne({ where: { content_id } });
      if (!priceRow || !priceRow.price) {
        return res.status(404).json({ status: false, message: "Price not found" });
      }
      amount_cents = Math.round(parseFloat(priceRow.price) * 100);
      if (!Number.isFinite(amount_cents) || amount_cents <= 0) {
        return res.status(400).json({ status: false, message: "Invalid price" });
      }
    } else {
      const now = new Date();
      const existingPl = await UserSubscription.findOne({
        where: {
          uuid,
          playlist_id,
          subscription_till: { [Op.gte]: now },
        },
      });
      if (existingPl) {
        return res.json({ status: true, message: "Already purchased", purchased: true });
      }

      const items = await PlaylistDetails.findAll({
        where: { playlist_id, is_deleted: 0 },
        attributes: ["content_id"],
      });
      if (!items || items.length === 0) {
        return res.status(404).json({ status: false, message: "Playlist not found or empty" });
      }
      contentIds = items.map((it) => it.content_id);
      const prices = await PriceList.findAll({
        where: { content_id: { [Op.in]: contentIds } },
        attributes: ["content_id", "price"],
      });
      if (!prices || prices.length === 0) {
        return res.status(404).json({ status: false, message: "Price not found" });
      }
      const total = prices.reduce((sum, row) => sum + (row.price ? parseFloat(row.price) : 0), 0);
      amount_cents = Math.round(total * 100);
      if (!Number.isFinite(amount_cents) || amount_cents <= 0) {
        return res.status(400).json({ status: false, message: "Invalid price" });
      }
    }

    const idempotencyKey =
      req.get("Idempotency-Key") ||
      `wallet:purchase:${uuid}:${content_id ? `content:${content_id}` : `playlist:${playlist_id}`}`;

    const debitResult = await walletRepository.debit({
      user_id,
      uuid,
      amount_cents,
      currency,
      idempotencyKey,
      ref_type: content_id ? "content" : "playlist",
      ref_id: content_id || playlist_id,
    });

    if (debitResult.insufficient) {
      return res.status(400).json({ status: false, message: "Insufficient funds", data: { balance_cents: debitResult.balance_cents, transaction: debitResult.transaction } });
    }

    const subscriptionTill = new Date();
    subscriptionTill.setDate(subscriptionTill.getDate() + 30);

    if (content_id) {
      await UserSubscription.upsert({
        user_id,
        uuid,
        content_id,
        playlist_id: null,
        subscription_on: new Date(),
        subscription_till: subscriptionTill,
      });
    } else {
      await UserSubscription.upsert({
        user_id,
        uuid,
        content_id: null,
        playlist_id,
        subscription_on: new Date(),
        subscription_till: subscriptionTill,
      });

      if (contentIds && contentIds.length > 0) {
        const bulkData = contentIds.map((cid) => ({
          user_id,
          uuid,
          content_id: cid,
          playlist_id: null,
          subscription_on: new Date(),
          subscription_till: subscriptionTill,
        }));
        await UserSubscription.bulkCreate(bulkData, {
          updateOnDuplicate: ["subscription_till", "subscription_on"],
        });
      }
    }

    return res.json({
      status: true,
      message: "Purchased via wallet",
      data: { balance_cents: debitResult.balance_cents },
    });
  } catch (e) {
    return res.status(500).json({ status: false, error: e.message });
  }
};

exports.transactions = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { limit = 20, offset = 0 } = req.query || {};
    const rows = await walletRepository.listTransactions(uuid, { limit, offset });
    return res.json({ status: true, data: rows });
  } catch (e) {
    return res.status(500).json({ status: false, error: e.message });
  }
};
