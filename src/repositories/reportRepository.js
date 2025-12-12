// src/repositories/reportRepository.js
const { Op } = require("sequelize");
const Report = require("../models/report/report"); // adjust path

function normalizeReportPayload({
  reporter_uuid,
  reported_uuid,
  content_id,
  comment_id,
  report_type,
  category,
  description,
  evidence,
}) {
  return {
    reporter_uuid,
    reported_uuid: reported_uuid || null,
    content_id: content_id ? Number(content_id) : null,
    comment_id: comment_id ? Number(comment_id) : null,
    report_type,
    category,
    description: description || null,
    evidence: evidence || null,
  };
}

class reportRepository {
  async createReport(payload) {
    const data = normalizeReportPayload(payload);
    const row = await Report.create(data);
    return row;
  }

  async listReportsAdmin({
    status,
    report_type,
    category,
    reporter_uuid,
    reported_uuid,
    content_id,
    comment_id,
    limit = 50,
    offset = 0,
  }) {
    const where = {};
    if (status) where.status = status;
    if (report_type) where.report_type = report_type;
    if (category) where.category = category;
    if (reporter_uuid) where.reporter_uuid = reporter_uuid;
    if (reported_uuid) where.reported_uuid = reported_uuid;
    if (content_id) where.content_id = Number(content_id);
    if (comment_id) where.comment_id = Number(comment_id);

    const { rows, count } = await Report.findAndCountAll({
      where,
      order: [["created_at", "DESC"]],
      limit,
      offset,
    });

    return { rows, count };
  }

  async updateReportStatus(reportId, { status, admin_notes, resolved_at }) {
    const row = await Report.findByPk(reportId);
    if (!row) return null;

    if (status) row.status = status;
    if (admin_notes !== undefined) row.admin_notes = admin_notes;

    // If setting to a resolved state, set resolved_at automatically unless provided
    if (["REVIEWED", "ACTION_TAKEN", "REJECTED"].includes(status)) {
      row.resolved_at = resolved_at ? new Date(resolved_at) : new Date();
    }

    await row.save();
    return row;
  }

  async listReportsByReporter(reporter_uuid, { limit = 50, offset = 0 } = {}) {
    const { rows, count } = await Report.findAndCountAll({
      where: { reporter_uuid },
      order: [["created_at", "DESC"]],
      limit,
      offset,
    });
    return { rows, count };
  }
}

module.exports = new reportRepository();
