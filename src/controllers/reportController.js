// src/controllers/reportController.js
const reportRepository = require("../repositories/reportRepository");

function validateReportInput(body) {
  const {
    reporter_uuid,
    reported_uuid,
    content_id,
    comment_id,
    report_type,
    category,
  } = body;

  if (!reporter_uuid) return "reporter_uuid is required";
  if (!report_type) return "report_type is required";
  if (!category) return "category is required";

  if (report_type === "CONTENT") {
    if (!content_id) return "content_id is required when report_type=CONTENT";
  } else if (report_type === "COMMENT") {
    if (!comment_id) return "comment_id is required when report_type=COMMENT";
  } else if (report_type === "USER" || report_type === "CREATOR") {
    if (!reported_uuid)
      return "reported_uuid is required when report_type=USER/CREATOR";
  }

  return null;
}

async function createReport(req, res) {
  try {
    const reporter_uuid = req.headers["uuid"];
    req.body.reporter_uuid = reporter_uuid;
    const err = validateReportInput(req.body);
    if (err) return res.status(400).json({ status: false, message: err });

    const row = await reportRepository.createReport(req.body);

    return res.status(201).json({
      status: true,
      message: "Report submitted",
      data: row,
    });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
}

// User: list own reports
async function listMyReports(req, res) {
  try {
    const reporter_uuid = req.headers["uuid"]; // or from auth middleware
    if (!reporter_uuid)
      return res
        .status(400)
        .json({ status: false, message: "reporter_uuid is required" });

    const limit = Math.min(Number(req.query.limit || 50), 200);
    const offset = Number(req.query.offset || 0);

    const data = await reportRepository.listReportsByReporter(reporter_uuid, {
      limit,
      offset,
    });

    return res.json({ status: true, ...data, meta: { limit, offset } });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
}

// Admin: list reports with filters
async function adminListReports(req, res) {
  try {
    const limit = Math.min(Number(req.query.limit || 50), 200);
    const offset = Number(req.query.offset || 0);

    const data = await reportRepository.listReportsAdmin({
      status: req.query.status,
      report_type: req.query.report_type,
      category: req.query.category,
      reporter_uuid: req.query.reporter_uuid,
      reported_uuid: req.query.reported_uuid,
      content_id: req.query.content_id,
      comment_id: req.query.comment_id,
      limit,
      offset,
    });

    return res.json({ status: true, ...data, meta: { limit, offset } });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
}

// Admin: update report status
async function adminUpdateReport(req, res) {
  try {
    const reportId = req.params.id;
    const { status, admin_notes, resolved_at } = req.body;

    if (!status && admin_notes === undefined) {
      return res
        .status(400)
        .json({ status: false, message: "status or admin_notes is required" });
    }

    const row = await reportRepository.updateReportStatus(reportId, {
      status,
      admin_notes,
      resolved_at,
    });
    if (!row)
      return res
        .status(404)
        .json({ status: false, message: "Report not found" });

    return res.json({ status: true, message: "Report updated", data: row });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
}

module.exports = {
  createReport,
  listMyReports,
  adminListReports,
  adminUpdateReport,
};
