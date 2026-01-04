const userRepository = require("../repositories/userRepository");
const walletRepository = require("../repositories/walletRepository");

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
