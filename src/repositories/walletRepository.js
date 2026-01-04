require("dotenv").config();
const sequelize = require("../models/index");
const { Sequelize } = require("sequelize");
const WalletAccount = require("../models/wallet/walletAccount");
const WalletTransaction = require("../models/wallet/walletTransaction");

async function findOrCreateAccount(user_id, uuid, currency = "INR", t = null) {
  const opts = t ? { transaction: t } : {};
  let account = await WalletAccount.findOne({
    where: { user_id, uuid, currency },
    ...opts,
  });
  if (!account) {
    account = await WalletAccount.create(
      { user_id, uuid, currency, balance_cents: 0 },
      opts
    );
  }
  return account;
}

async function getAccountByUuid(uuid, currency = "INR") {
  return await WalletAccount.findOne({ where: { uuid, currency } });
}

async function listTransactions(uuid, { limit = 20, offset = 0 } = {}) {
  const rows = await WalletTransaction.findAll({
    where: { uuid },
    order: [["created_at", "DESC"]],
    limit: parseInt(limit),
    offset: parseInt(offset),
  });
  return rows;
}

async function credit({ user_id, uuid, amount_cents, currency = "INR", idempotencyKey = null, ref_type = null, ref_id = null }) {
  if (!Number.isInteger(amount_cents) || amount_cents <= 0) {
    throw new Error("amount_cents must be a positive integer");
  }
  return await sequelize.transaction(async (t) => {
    if (idempotencyKey) {
      const existing = await WalletTransaction.findOne({ where: { idempotency_key: idempotencyKey }, transaction: t, lock: t.LOCK.UPDATE });
      if (existing) {
        const account = await WalletAccount.findOne({ where: { wallet_account_id: existing.wallet_account_id }, transaction: t });
        return { transaction: existing, balance_cents: account.balance_cents };
      }
    }

    const account = await findOrCreateAccount(user_id, uuid, currency, t);

    const tx = await WalletTransaction.create(
      {
        wallet_account_id: account.wallet_account_id,
        user_id,
        uuid,
        type: "credit",
        amount_cents,
        currency,
        idempotency_key: idempotencyKey,
        status: "pending",
        ref_type,
        ref_id,
      },
      { transaction: t }
    );

    await WalletAccount.update(
      { balance_cents: Sequelize.literal(`balance_cents + ${amount_cents}`) },
      { where: { wallet_account_id: account.wallet_account_id }, transaction: t }
    );

    await tx.update({ status: "posted" }, { transaction: t });

    const fresh = await WalletAccount.findOne({ where: { wallet_account_id: account.wallet_account_id }, transaction: t });
    return { transaction: tx, balance_cents: fresh.balance_cents };
  });
}

async function debit({ user_id, uuid, amount_cents, currency = "INR", idempotencyKey = null, ref_type = null, ref_id = null }) {
  if (!Number.isInteger(amount_cents) || amount_cents <= 0) {
    throw new Error("amount_cents must be a positive integer");
  }
  return await sequelize.transaction(async (t) => {
    if (idempotencyKey) {
      const existing = await WalletTransaction.findOne({ where: { idempotency_key: idempotencyKey }, transaction: t, lock: t.LOCK.UPDATE });
      if (existing) {
        const account = await WalletAccount.findOne({ where: { wallet_account_id: existing.wallet_account_id }, transaction: t });
        return { transaction: existing, balance_cents: account.balance_cents };
      }
    }

    const account = await findOrCreateAccount(user_id, uuid, currency, t);

    const locked = await WalletAccount.findOne({
      where: { wallet_account_id: account.wallet_account_id },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!locked || locked.balance_cents < amount_cents) {
      const tx = await WalletTransaction.create(
        {
          wallet_account_id: account.wallet_account_id,
          user_id,
          uuid,
          type: "debit",
          amount_cents,
          currency,
          idempotency_key: idempotencyKey,
          status: "failed",
          ref_type,
          ref_id,
        },
        { transaction: t }
      );
      const current = locked ? locked.balance_cents : account.balance_cents;
      return { transaction: tx, balance_cents: current, insufficient: true };
    }

    const tx = await WalletTransaction.create(
      {
        wallet_account_id: account.wallet_account_id,
        user_id,
        uuid,
        type: "debit",
        amount_cents,
        currency,
        idempotency_key: idempotencyKey,
        status: "pending",
        ref_type,
        ref_id,
      },
      { transaction: t }
    );

    await WalletAccount.update(
      { balance_cents: Sequelize.literal(`balance_cents - ${amount_cents}`) },
      { where: { wallet_account_id: account.wallet_account_id }, transaction: t }
    );

    await tx.update({ status: "posted" }, { transaction: t });

    const fresh = await WalletAccount.findOne({ where: { wallet_account_id: account.wallet_account_id }, transaction: t });
    return { transaction: tx, balance_cents: fresh.balance_cents };
  });
}

module.exports = {
  findOrCreateAccount,
  getAccountByUuid,
  listTransactions,
  credit,
  debit,
};
