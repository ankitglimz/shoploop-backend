const DeviceToken = require("../models/user/deviceToken");
const { ensureEndpointArn, publishToEndpoint } = require("../utils/pushService");

const registerToken = async (req, res) => {
  try {
    const userId = req.user?.user_id;
    if (!userId) return res.status(401).json({ message: "unauthorized" });

    const { token, platform, app_version } = req.body || {};
    if (!token || !platform) return res.status(400).json({ message: "token and platform required" });

    // Ensure SNS endpoint
    const ensured = await ensureEndpointArn({ platform, token });
    if (!ensured.ok) return res.status(500).json({ ok: false, error: ensured.code });

    // upsert by token and save endpoint_arn
    const [row, created] = await DeviceToken.findOrCreate({
      where: { token },
      defaults: {
        user_id: userId,
        platform,
        token,
        endpoint_arn: ensured.endpointArn,
        app_version,
        last_seen_at: new Date(),
      },
    });

    if (!created) {
      await row.update({ user_id: userId, platform, endpoint_arn: ensured.endpointArn, app_version, last_seen_at: new Date(), is_deleted: 0 });
    }

    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};

const sendTest = async (req, res) => {
  try {
    const userId = req.user?.user_id;
    if (!userId) return res.status(401).json({ message: "unauthorized" });

    const tokens = await DeviceToken.findAll({ where: { user_id: userId, is_deleted: 0 }, limit: 5, order: [["updated_at", "DESC"]] });
    if (!tokens.length) return res.status(404).json({ message: "no tokens" });

    const results = await Promise.all(tokens.map(async (t) => {
      if (!t.endpoint_arn) {
        const ensured = await ensureEndpointArn({ platform: t.platform, token: t.token });
        if (ensured.ok) await t.update({ endpoint_arn: ensured.endpointArn });
      }
      if (!t.endpoint_arn && !(t.endpoint_arn = t.endpoint_arn)) {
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
