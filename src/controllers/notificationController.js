const DeviceToken = require("../models/user/deviceToken");
const NotificationPreference = require("../models/notifications/notificationPreference");
const ScheduledNotification = require("../models/notifications/scheduledNotification");
const { ensureEndpointArn, publishToEndpoint } = require("../utils/pushService");

// Public register token (no full authMiddleware; only requires auth_token/uuid)
const registerTokenPublic = async (req, res) => {
  try {
    const userUuid = req.headers?.uuid;
    const authToken = req.headers?.auth_token;
    if (!userUuid || !authToken) return res.status(401).json({ ok: false, error: "auth_token and uuid headers required" });

    // Minimal token validation: ensure it belongs to the user
    const authUserRepository = require("../repositories/authRepository");
    const isValid = await authUserRepository.checkAuthentication(authToken, userUuid);
    if (!isValid) return res.status(401).json({ ok: false, error: "invalid auth" });

    const { token, platform, app_version } = req.body || {};
    if (!token || !platform) return res.status(400).json({ ok: false, error: "token and platform required" });

    // Ensure SNS endpoint
    const ensured = await ensureEndpointArn({ platform, token });
    if (!ensured.ok) return res.status(500).json({ ok: false, error: ensured.code });

    // upsert by token and save endpoint_arn
    const [row, created] = await DeviceToken.findOrCreate({
      where: { token },
      defaults: {
        user_uuid: userUuid,
        platform,
        token,
        endpoint_arn: ensured.endpointArn,
        app_version,
        last_seen_at: new Date(),
      },
    });

    if (!created) {
      await row.update({ 
        user_uuid: userUuid, 
        platform, 
        endpoint_arn: ensured.endpointArn, 
        app_version, 
        last_seen_at: new Date(), 
        is_deleted: 0 
      });
    }

    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

const registerToken = async (req, res) => {
  try {
    const userUuid = req.headers?.uuid;
    if (!userUuid) return res.status(401).json({ message: "unauthorized" });

    const { token, platform, app_version } = req.body || {};
    if (!token || !platform) return res.status(400).json({ message: "token and platform required" });

    // Ensure SNS endpoint
    const ensured = await ensureEndpointArn({ platform, token });
    if (!ensured.ok) return res.status(500).json({ ok: false, error: ensured.code });

    // upsert by token and save endpoint_arn
    const [row, created] = await DeviceToken.findOrCreate({
      where: { token },
      defaults: {
        user_uuid: userUuid,
        platform,
        token,
        endpoint_arn: ensured.endpointArn,
        app_version,
        last_seen_at: new Date(),
      },
    });

    if (!created) {
      await row.update({ 
        user_uuid: userUuid, 
        platform, 
        endpoint_arn: ensured.endpointArn, 
        app_version, 
        last_seen_at: new Date(), 
        is_deleted: 0 
      });
    }

    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

const sendTest = async (req, res) => {
  try {
    const userUuid = req.headers?.uuid;
    if (!userUuid) return res.status(401).json({ message: "unauthorized" });

    const tokens = await DeviceToken.findAll({ 
      where: { user_uuid: userUuid, is_deleted: 0 }, 
      limit: 5, 
      order: [["updated_at", "DESC"]] 
    });
    if (!tokens.length) return res.status(404).json({ message: "no tokens" });

    const results = await Promise.all(tokens.map(async (t) => {
      if (!t.endpoint_arn) {
        const ensured = await ensureEndpointArn({ platform: t.platform, token: t.token });
        if (ensured.ok) await t.update({ endpoint_arn: ensured.endpointArn });
      }
      if (!t.endpoint_arn) {
        return { id: t.id, ok: false, code: "sns/no-endpoint" };
      }
      const r = await publishToEndpoint(t.endpoint_arn, t.platform, { title: "Glimz", body: "Test notification" });
      if (!r.ok && r.invalid) await t.update({ is_deleted: 1 });
      return { id: t.id, ok: r.ok, code: r.code, msgId: r.id };
    }));

    return res.json({ ok: true, results });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

module.exports = { registerToken, sendTest };

// Preferences: Get current user's notification preferences
const getPreferences = async (req, res) => {
  try {
    const userUuid = req.headers?.uuid;
    if (!userUuid) return res.status(401).json({ message: "unauthorized" });

    const pref = await NotificationPreference.findOne({ where: { user_uuid: userUuid } });
    if (!pref) {
      return res.json({ ok: true, data: { user_uuid: userUuid, push_enabled: true } });
    }
    return res.json({ ok: true, data: pref });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

// Preferences: Upsert current user's notification preferences
const updatePreferences = async (req, res) => {
  try {
    const userUuid = req.headers?.uuid;
    if (!userUuid) return res.status(401).json({ message: "unauthorized" });

    const { push_enabled, quiet_hours_start, quiet_hours_end } = req.body || {};
    const [row, created] = await NotificationPreference.findOrCreate({
      where: { user_uuid: userUuid },
      defaults: { user_uuid: userUuid, push_enabled: push_enabled ?? true, quiet_hours_start, quiet_hours_end },
    });
    if (!created) {
      await row.update({
        push_enabled: typeof push_enabled === "boolean" ? push_enabled : row.push_enabled,
        quiet_hours_start: quiet_hours_start ?? row.quiet_hours_start,
        quiet_hours_end: quiet_hours_end ?? row.quiet_hours_end,
      });
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

// Schedule: Create a scheduled notification
const scheduleNotification = async (req, res) => {
  try {
    const userUuid = req.headers?.uuid;
    if (!userUuid) return res.status(401).json({ message: "unauthorized" });

    const { title, body, data, send_at, audience = "all", platform = "all", uuid_list } = req.body || {};
    if (!send_at) return res.status(400).json({ ok: false, error: "send_at required" });
    if (!title && !body) return res.status(400).json({ ok: false, error: "title or body required" });
    if (!["all", "creators", "viewers", "uuid_list"].includes(audience)) {
      return res.status(400).json({ ok: false, error: "invalid audience" });
    }
    if (!["all", "android", "ios", "web"].includes(platform)) {
      return res.status(400).json({ ok: false, error: "invalid platform" });
    }
    if (audience === "uuid_list" && (!Array.isArray(uuid_list) || uuid_list.length === 0)) {
      return res.status(400).json({ ok: false, error: "uuid_list required for audience=uuid_list" });
    }

    const row = await ScheduledNotification.create({
      title,
      body,
      data: data || null,
      send_at: new Date(send_at),
      audience,
      platform,
      uuid_list: audience === "uuid_list" ? uuid_list : null,
      status: "pending",
      created_by_uuid: userUuid,
    });
    return res.json({ ok: true, id: row.id });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

// Schedule: Get a scheduled notification by id
const getScheduledNotification = async (req, res) => {
  try {
    const id = req.params?.id;
    if (!id) return res.status(400).json({ ok: false, error: "id required" });
    const row = await ScheduledNotification.findByPk(id);
    if (!row) return res.status(404).json({ ok: false, error: "not found" });
    return res.json({ ok: true, data: row });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

// Schedule: Cancel a scheduled notification if pending
const cancelScheduledNotification = async (req, res) => {
  try {
    const id = req.params?.id;
    if (!id) return res.status(400).json({ ok: false, error: "id required" });
    const row = await ScheduledNotification.findByPk(id);
    if (!row) return res.status(404).json({ ok: false, error: "not found" });
    if (row.status !== "pending") return res.status(409).json({ ok: false, error: "cannot cancel now" });
    await row.update({ status: "canceled" });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

module.exports = {
  registerTokenPublic,
  registerToken,
  sendTest,
  getPreferences,
  updatePreferences,
  scheduleNotification,
  getScheduledNotification,
  cancelScheduledNotification,
};

