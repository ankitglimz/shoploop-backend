// src/controllers/blockController.js
const blockRepository = require("../repositories/blockRepository");

function validateBlockInput(body) {
  const { blocker_uuid, blocked_uuid, block_type, blocked_content_id } = body;

  if (!blocker_uuid) return "blocker_uuid is required";
  if (!block_type) return "block_type is required";

  if (block_type === "CONTENT") {
    if (!blocked_content_id)
      return "blocked_content_id is required when block_type=CONTENT";
  } else {
    if (!blocked_uuid)
      return "blocked_uuid is required when block_type is USER/CREATOR";
  }

  return null;
}

async function block(req, res) {
  try {
    const blocker_uuid = req.headers["uuid"];
    req.body.blocker_uuid = blocker_uuid;
    const err = validateBlockInput(req.body);
    if (err) return res.status(400).json({ status: false, message: err });

    const { row, created } = await blockRepository.upsertBlock(req.body);

    return res.json({
      status: true,
      message: created ? "Blocked successfully" : "Already blocked",
      data: row,
    });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
}

async function unblock(req, res) {
  try {
    const blocker_uuid = req.headers["uuid"];
    req.body.blocker_uuid = blocker_uuid;
    const err = validateBlockInput(req.body);
    if (err) return res.status(400).json({ status: false, message: err });

    const deletedCount = await blockRepository.removeBlock(req.body);

    return res.json({
      status: true,
      message: deletedCount ? "Unblocked successfully" : "Not blocked",
      data: { deletedCount },
    });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
}

async function listMyBlocks(req, res) {
  try {
    const blocker_uuid = req.headers["uuid"];
    // req.body.blocker_uuid = blocker_uuid;
    // const blocker_uuid = req.query.blocker_uuid || req.body.blocker_uuid; // or from auth middleware
    if (!blocker_uuid)
      return res
        .status(400)
        .json({ status: false, message: "blocker_uuid is required" });

    const limit = Math.min(Number(req.query.limit || 50), 200);
    const offset = Number(req.query.offset || 0);

    const rows = await blockRepository.listBlocksByUser(blocker_uuid, {
      limit,
      offset,
    });

    return res.json({
      status: true,
      data: rows,
      meta: { limit, offset, count: rows.length },
    });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
}

module.exports = {
  block,
  unblock,
  listMyBlocks,
};
