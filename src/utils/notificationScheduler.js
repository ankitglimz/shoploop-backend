const { Op } = require("sequelize");
const ScheduledNotification = require("../models/notifications/scheduledNotification");
const NotificationPreference = require("../models/notifications/notificationPreference");
const Users = require("../models/user/users");
const DeviceToken = require("../models/user/deviceToken");
const { ensureEndpointArn, publishToEndpoint } = require("./pushService");

let running = false;

function nowHHMM() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function isInQuietHours(start, end) {
  if (!start || !end) return false;
  const current = nowHHMM();
  if (start <= end) {
    return current >= start && current < end;
  }
  // crosses midnight
  return current >= start || current < end;
}

async function resolveAudience(audience, uuidList) {
  if (audience === "uuid_list") return Array.isArray(uuidList) ? uuidList : [];
  const where = { is_deleted: 0 };
  if (audience === "creators") where.is_creator = 1;
  if (audience === "viewers") where.is_creator = 0;
  const rows = await Users.findAll({ where, attributes: ["uuid"], limit: 5000 });
  return rows.map((r) => r.uuid);
}

async function filterByPreferences(uuids) {
  if (!uuids.length) return [];
  const prefs = await NotificationPreference.findAll({
    where: { user_uuid: { [Op.in]: uuids } },
    attributes: ["user_uuid", "push_enabled", "quiet_hours_start", "quiet_hours_end"],
  });
  const prefMap = new Map(prefs.map((p) => [p.user_uuid, p]));
  const result = [];
  for (const u of uuids) {
    const pref = prefMap.get(u);
    if (!pref) {
      // default enabled if no prefs
      result.push(u);
      continue;
    }
    if (pref.push_enabled === false) continue;
    if (isInQuietHours(pref.quiet_hours_start, pref.quiet_hours_end)) continue;
    result.push(u);
  }
  return result;
}

async function getTokensForUuids(uuids, platform) {
  if (!uuids.length) return [];
  const where = { user_uuid: { [Op.in]: uuids }, is_deleted: 0 };
  if (platform && platform !== "all") where.platform = platform;
  return DeviceToken.findAll({ where, limit: 10000, order: [["updated_at", "DESC"]] });
}

async function dispatchTokens(tokens, title, body, data) {
  const results = [];
  for (const t of tokens) {
    try {
      if (!t.endpoint_arn) {
        const ensured = await ensureEndpointArn({ platform: t.platform, token: t.token });
        if (ensured.ok) await t.update({ endpoint_arn: ensured.endpointArn });
      }
      if (!t.endpoint_arn) {
        results.push({ id: t.id, ok: false, code: "sns/no-endpoint" });
        continue;
      }
      const r = await publishToEndpoint(t.endpoint_arn, t.platform, { title, body, data });
      if (!r.ok && r.invalid) await t.update({ is_deleted: 1 });
      results.push({ id: t.id, ok: r.ok, code: r.code, msgId: r.id });
    } catch (e) {
      results.push({ id: t.id, ok: false, code: e.code || e.name || "error" });
    }
  }
  return results;
}

async function processDue() {
  if (running) return;
  running = true;
  try {
    const due = await ScheduledNotification.findAll({
      where: {
        status: "pending",
        send_at: { [Op.lte]: new Date() },
      },
      order: [["send_at", "ASC"]],
      limit: 5,
    });
    for (const job of due) {
      // mark processing
      await job.update({ status: "processing" });
      const uuids = await resolveAudience(job.audience, job.uuid_list || []);
      const filteredUuids = await filterByPreferences(uuids);
      const tokens = await getTokensForUuids(filteredUuids, job.platform);
      if (!tokens.length) {
        await job.update({ status: "failed" });
        continue;
      }
      const results = await dispatchTokens(tokens, job.title, job.body, job.data || {});
      const anySuccess = results.some((r) => r.ok);
      await job.update({ status: anySuccess ? "sent" : "failed" });
    }
  } catch (e) {
    // swallow errors; next tick will retry
  } finally {
    running = false;
  }
}

function startNotificationScheduler() {
  setInterval(processDue, 60 * 1000);
}

module.exports = { startNotificationScheduler, processDue };
