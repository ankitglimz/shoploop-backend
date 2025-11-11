require("dotenv").config();
const { randomUUID } = require("crypto");
const SequelizeLib = require("sequelize");
const sequelize = require("../models/index");
const Users = require("../models/user/users");
const DeviceToken = require("../models/user/deviceToken");
const NotificationPreference = require("../models/notifications/notificationPreference");
const ScheduledNotification = require("../models/notifications/scheduledNotification");
const { processDue } = require("../utils/notificationScheduler");

async function run() {
  const qi = sequelize.getQueryInterface();

  const mDevice = require("../migrations/20251104094500-create-device-tokens.js");
  const mPrefs = require("../migrations/20251110000001-create-notification-preferences.js");
  const mSched = require("../migrations/20251110000002-create-scheduled-notifications.js");
  await mDevice.up(qi, SequelizeLib);
  await mPrefs.up(qi, SequelizeLib);
  await mSched.up(qi, SequelizeLib);

  const uuid = randomUUID();
  const mobile = "9" + Math.floor(1e9 + Math.random() * 9e9).toString().slice(0, 9);

  const user = await Users.create({ uuid, mobile_no: mobile, is_creator: 0, otp_verified: 1 });

  const token = "test-token-" + randomUUID();
  const [dt] = await DeviceToken.findOrCreate({
    where: { token },
    defaults: { user_uuid: uuid, platform: "android", token, app_version: "1.0.0", last_seen_at: new Date() },
  });

  const [pref] = await NotificationPreference.findOrCreate({
    where: { user_uuid: uuid },
    defaults: { user_uuid: uuid, push_enabled: true },
  });

  const job = await ScheduledNotification.create({
    title: "Test Title",
    body: "Test Body",
    data: { key: "value" },
    send_at: new Date(Date.now() - 60 * 1000),
    audience: "uuid_list",
    platform: "all",
    uuid_list: [uuid],
    status: "pending",
    created_by_uuid: uuid,
  });

  await processDue();

  const reloaded = await ScheduledNotification.findByPk(job.id);
  console.log(JSON.stringify({
    ok: true,
    uuid,
    device_token_id: dt.id,
    scheduled_id: job.id,
    status: reloaded?.status || null,
  }));

  await sequelize.close();
}

run().catch(async (e) => {
  console.error(JSON.stringify({ ok: false, error: e.message }));
  try { await sequelize.close(); } catch {}
  process.exit(1);
});
