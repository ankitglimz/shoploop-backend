const jwt = require("jsonwebtoken");
const Joi = require("joi");
const { OAuth2Client } = require("google-auth-library");

const userRepository = require("../repositories/userRepository");
const uniqueGenerator = require("../utils/uniqueGenerator");
const DeviceToken = require("../models/user/deviceToken");
const { ensureEndpointArn } = require("../utils/pushService");
const viewerRepository = require("../repositories/viewerRepository");

const oauthClient = new OAuth2Client();

function getAudienceForPlatform(platform) {
  if (platform === "ios") {
    return process.env.IOS_WEB_CLIENT_ID || process.env.ANDROID_WEB_CLIENT_ID;
  }
  return process.env.ANDROID_WEB_CLIENT_ID;
}

async function verifyGoogleIdToken({ idToken, platform }) {
  const audience = getAudienceForPlatform(platform);
  if (!audience) {
    return { ok: false, code: "env/missing-client-id" };
  }

  try {
    const ticket = await oauthClient.verifyIdToken({
      idToken,
      audience,
    });
    const payload = ticket.getPayload();
    if (!payload?.sub) return { ok: false, code: "google/invalid-token" };

    return {
      ok: true,
      data: {
        sub: payload.sub,
        email: payload.email || null,
        email_verified: payload.email_verified ?? null,
        name: payload.name || null,
        picture: payload.picture || null,
      },
    };
  } catch (err) {
    return { ok: false, code: "google/verify-failed", error: err?.message || String(err) };
  }
}

async function upsertAuthToken(user) {
  const auth_token = jwt.sign({ user_id: user.user_id }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });

  const existingAuth = await userRepository.findAuthByUserId(user.user_id);
  if (existingAuth) {
    await userRepository.updateUserAuth(user.user_id, auth_token);
  } else {
    await userRepository.createUserAuth(user.user_id, user.uuid, auth_token);
  }

  return auth_token;
}

async function upsertDeviceToken({ uuid, platform, device_token, app_version }) {
  if (!device_token || !platform) return;

  try {
    const ensured = await ensureEndpointArn({ platform, token: device_token });
    let endpoint_arn = null;
    if (ensured.ok) endpoint_arn = ensured.endpointArn;

    const [row, created] = await DeviceToken.findOrCreate({
      where: { token: device_token },
      defaults: {
        user_uuid: uuid,
        platform,
        token: device_token,
        endpoint_arn,
        app_version,
        last_seen_at: new Date(),
      },
    });

    if (!created) {
      const updateData = {
        user_uuid: uuid,
        platform,
        app_version,
        last_seen_at: new Date(),
        is_deleted: 0,
      };
      if (endpoint_arn) updateData.endpoint_arn = endpoint_arn;
      await row.update(updateData);
    }
  } catch (err) {
    console.error("Error registering device token during google signin:", err?.message || err);
  }
}

function sanitizeBaseUsername(v) {
  if (!v || typeof v !== "string") return "user";
  let base = v.toLowerCase();
  const at = base.indexOf("@");
  if (at > 0) base = base.slice(0, at);
  base = base.replace(/[^a-z0-9._]/g, "");
  if (!/^[a-z]/.test(base)) base = "u" + base;
  if (base.length < 3) base = (base + "xxx").slice(0, 3);
  if (base.length > 30) base = base.slice(0, 30);
  return base;
}

async function ensureUniqueUsername(base, uuid) {
  let candidate = base;
  let attempt = 0;
  while (true) {
    const existing = await viewerRepository.getUsername(candidate);
    if (!existing) return candidate;
    attempt += 1;
    const suffix = (uuid ? uuid.slice(-4) : "x") + (attempt > 1 ? String(attempt) : "");
    const maxBaseLen = 30 - String(suffix).length;
    candidate = base.slice(0, maxBaseLen) + suffix;
  }
}

exports.signin = async (req, res) => {
  const schema = Joi.object({
    id_token: Joi.string().required(),
    firebase_uid: Joi.string().required(),
    platform: Joi.string().valid("android", "ios").required(),
    device_token: Joi.string().required(),
    app_version: Joi.string().optional(),
  });

  const { error, value } = schema.validate(req.body || {});
  if (error) {
    return res.json({ status: false, code: 202, message: error.details[0].message });
  }

  try {
    const { id_token, firebase_uid, platform, device_token, app_version } = value;

    const verified = await verifyGoogleIdToken({ idToken: id_token, platform });
    if (!verified.ok) {
      return res.json({ status: false, code: 401, message: verified.code });
    }

    const { sub, email, name: fullName } = verified.data;

    let user = await userRepository.findUserByFirebaseUid(firebase_uid);
    if (!user) user = await userRepository.findUserByGoogleSub(sub);
    if (!user && email) user = await userRepository.findUserByEmail(email);

    if (!user) {
      const uuid = uniqueGenerator.generateUniqueCode();
      user = await userRepository.createGoogleUser({
        uuid,
        firebase_uid,
        google_sub: sub,
        email,
      });
    } else {
      const conflict = await userRepository.findOtherUserWithGoogleSub(sub, user.uuid);
      if (conflict) {
        return res.json({ status: false, code: 409, message: "google_account_already_linked" });
      }

      const fbConflict = await userRepository.findOtherUserWithFirebaseUid(firebase_uid, user.uuid);
      if (fbConflict) {
        return res.json({ status: false, code: 409, message: "firebase_uid_already_linked" });
      }

      await userRepository.updateUserGoogleFields(user.uuid, {
        firebase_uid,
        google_sub: sub,
        email,
      });

      user = await userRepository.getUserModelByUuid(user.uuid);
    }

    await userRepository.markUserVerifiedAndLogin(user.uuid);

    const auth_token = await upsertAuthToken(user);

    let viewer = await viewerRepository.getViewerDetail(user.uuid);
    if (!viewer) {
      const base = sanitizeBaseUsername(fullName || email || user.uuid || "user");
      const username = await ensureUniqueUsername(base, user.uuid);
      let first_name = null;
      let last_name = null;
      if (fullName && typeof fullName === "string") {
        const parts = fullName.trim().split(/\s+/);
        first_name = parts[0] || null;
        const rest = parts.slice(1).join(" ");
        last_name = rest || null;
      }
      viewer = await viewerRepository.createViewer(
        user.uuid,
        first_name,
        last_name,
        email || null,
        username,
        null
      );
      await userRepository.updateUser(user.uuid, 0, username, email || null);
    }

    await upsertDeviceToken({
      uuid: user.uuid,
      platform,
      device_token,
      app_version,
    });

    return res.json({
      status: true,
      code: 200,
      message: "Google sign-in successful!",
      auth_token,
      uuid: user.uuid,
      user,
      viewer,
    });
  } catch (err) {
    console.error(err);
    return res.json({ status: false, code: 500, message: "Server error" });
  }
};

exports.link = async (req, res) => {
  const schema = Joi.object({
    id_token: Joi.string().required(),
    firebase_uid: Joi.string().required(),
  });

  const { error, value } = schema.validate(req.body || {});
  if (error) {
    return res.json({ status: false, code: 202, message: error.details[0].message });
  }

  try {
    const currentUuid = req.headers?.uuid;
    if (!currentUuid) {
      return res.json({ status: false, code: 401, message: "UUID not found" });
    }

    const { id_token, firebase_uid } = value;

    const verified = await verifyGoogleIdToken({ idToken: id_token, platform: "android" });
    if (!verified.ok) {
      return res.json({ status: false, code: 401, message: verified.code });
    }

    const { sub, email } = verified.data;

    const user = await userRepository.getUserModelByUuid(currentUuid);
    if (!user) {
      return res.json({ status: false, code: 404, message: "User not found" });
    }

    const conflict = await userRepository.findOtherUserWithGoogleSub(sub, currentUuid);
    if (conflict) {
      return res.json({ status: false, code: 409, message: "google_account_already_linked" });
    }

    const fbConflict = await userRepository.findOtherUserWithFirebaseUid(firebase_uid, currentUuid);
    if (fbConflict) {
      return res.json({ status: false, code: 409, message: "firebase_uid_already_linked" });
    }

    if (user.firebase_uid && user.firebase_uid !== firebase_uid) {
      return res.json({ status: false, code: 409, message: "firebase_uid_mismatch" });
    }

    await userRepository.updateUserGoogleFields(currentUuid, {
      firebase_uid,
      google_sub: sub,
      email,
    });

    const updated = await userRepository.getUserModelByUuid(currentUuid);

    return res.json({
      status: true,
      code: 200,
      message: "Google account linked successfully!",
      user: updated,
    });
  } catch (err) {
    console.error(err);
    return res.json({ status: false, code: 500, message: "Server error" });
  }
};

exports.unlink = async (req, res) => {
  try {
    const currentUuid = req.headers?.uuid;
    if (!currentUuid) {
      return res.json({ status: false, code: 401, message: "UUID not found" });
    }

    const user = await userRepository.getUserModelByUuid(currentUuid);
    if (!user) {
      return res.json({ status: false, code: 404, message: "User not found" });
    }

    await userRepository.updateUserGoogleFields(currentUuid, {
      firebase_uid: null,
      google_sub: null,
    });

    const updated = await userRepository.getUserModelByUuid(currentUuid);

    return res.json({
      status: true,
      code: 200,
      message: "Google account unlinked successfully!",
      user: updated,
    });
  } catch (err) {
    console.error(err);
    return res.json({ status: false, code: 500, message: "Server error" });
  }
};
