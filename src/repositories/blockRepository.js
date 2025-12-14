// src/repositories/blockRepository.js
const { Op } = require("sequelize");
const Block = require("../models/block/block"); // adjust path
const Creators = require("../models/creator/creators");

function normalizeBlockPayload({
  blocker_uuid,
  blocked_id,
  block_type,
  blocked_content_id,
  reason,
}) {
  return {
    blocker_uuid,
    blocked_id: blocked_id || null,
    block_type,
    blocked_content_id: blocked_content_id ? Number(blocked_content_id) : null,
    reason: reason || null,
  };
}
class BlockRepository {
  async upsertBlock(payload) {
    const data = normalizeBlockPayload(payload);
    const result = await Creators.findOne({
      where: { creator_id: data.blocked_id },
    });
    // Idempotent create using findOrCreate (relies on UNIQUE index)
    const [row, created] = await Block.findOrCreate({
      where: {
        blocker_uuid: data.blocker_uuid,
        blocked_uuid: result.uuid,
        block_type: data.block_type,
        blocked_content_id: data.blocked_content_id,
      },
      defaults: data,
    });

    // If it already exists but reason changed, optionally update reason
    if (!created && data.reason && row.reason !== data.reason) {
      row.reason = data.reason;
      await row.save();
    }

    return { row, created };
  }

  async removeBlock({
    blocker_uuid,
    blocked_id,
    block_type,
    blocked_content_id,
  }) {
    const result = await Creators.findOne({
      where: { creator_id: blocked_id },
    });
    const blocked_uuid = result ? result.uuid : null;
    const where = {
      blocker_uuid,
      blocked_uuid: blocked_uuid || null,
      block_type,
      blocked_content_id: blocked_content_id
        ? Number(blocked_content_id)
        : null,
    };

    const deletedCount = await Block.destroy({ where });
    return deletedCount;
  }

  async listBlocksByUser(blocker_uuid, { limit = 50, offset = 0 } = {}) {
    const rows = await Block.findAll({
      where: { blocker_uuid },
      order: [["created_at", "DESC"]],
      limit,
      offset,
    });
    return rows;
  }

  async isBlocked({ blocker_uuid, blocked_id }) {
    const result = await Creators.findOne({
      where: { creator_id: blocked_id },
    });
    console.log("isBlocked - found creator:", result);
    const blocked_uuid = result ? result.uuid : null;
    if (blocked_uuid === null) {
      return {
        message: "No such creator/user found",
        isBlocked: false,
      };
    }
    const row = await Block.findOne({
      where: { blocker_uuid, blocked_uuid },
    });
    console.log(
      "isBlocked - blocker_uuid:",
      blocker_uuid,
      "blocked_uuid:",
      blocked_uuid,
      "found:",
      !!row
    );
    return !!row;
  }
}

module.exports = new BlockRepository();
