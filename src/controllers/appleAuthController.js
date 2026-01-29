const jwt = require("jsonwebtoken");
const Joi = require("joi");
const { JWK, JWS } = require("node-jose");

const userRepository = require("../repositories/userRepository");
const uniqueGenerator = require("../utils/uniqueGenerator");
const DeviceToken = require("../models/user/deviceToken");
const { ensureEndpointArn } = require("../utils/pushService");
const viewerRepository = require("../repositories/viewerRepository");

const APPLE_ISSUER = "https://appleid.apple.com";
let appleJwks = null;

async function loadAppleJWKS() {
  const https = require("https");
  const response = await new Promise((resolve, reject) => {
    https.get(`${APPLE_ISSUER}/auth/keys`, (res) => {
      let data = "";
      res.on("data", chunk => data += chunk);
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on("error", reject);
  });
  appleJwks = await JWK.asKeyStore(response);
}
loadAppleJWKS();

function getAudiencesForPlatform(platform) {
  const ids = [];
  if (platform === "ios") {
    // For native iOS, Apple sets aud to the app's Bundle ID
    if (process.env.APPLE_BUNDLE_ID) ids.push(process.env.APPLE_BUNDLE_ID);
    if (process.env.APPLE_CLIENT_ID_IOS) ids.push(process.env.APPLE_CLIENT_ID_IOS);
    if (process.env.APPLE_CLIENT_ID) ids.push(process.env.APPLE_CLIENT_ID);
  } else {
    // For Android/web, use the Services ID (Web Client ID)
    if (process.env.APPLE_SERVICE_ID) ids.push(process.env.APPLE_SERVICE_ID);
    if (process.env.APPLE_CLIENT_ID_ANDROID) ids.push(process.env.APPLE_CLIENT_ID_ANDROID);
    if (process.env.APPLE_CLIENT_ID) ids.push(process.env.APPLE_CLIENT_ID);
  }
  // de-duplicate while preserving order
  return [...new Set(ids)];
}

async function verifyAppleIdToken({ idToken, platform }) {
  const audiences = getAudiencesForPlatform(platform);
  if (!audiences || audiences.length === 0) {
    return { ok: false, code: "env/missing-apple-client-id" };
  }

  let lastError = null;
  for (const audience of audiences) {
    try {
      const key = appleJwks.get(JSON.parse(Buffer.from(idToken.split('.')[0], 'base64')).kid);
      if (!key) throw new Error('Key not found');
      const { payload } = await JWS.createVerify(key).verify(idToken);
      const claims = JSON.parse(payload.toString());

      if (!claims?.sub) return { ok: false, code: "apple/invalid-token" };
      if (claims.iss !== APPLE_ISSUER) throw new Error('Invalid issuer');
      if (claims.aud !== audience) throw new Error('Invalid audience');

      return {
        ok: true,
        data: {
          sub: claims.sub,
          email: claims.email || null,
          email_verified: claims.email_verified ?? null,
        },
      };
    } catch (err) {
      lastError = err;
    }
  }

  return {
    ok: false,
    code: "apple/verify-failed",
    error: lastError?.message || String(lastError),
  };
}

async function upsertAuthToken(user) {
  const auth_token = jwt.sign(
    { user_id: user.user_id },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );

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
    console.error("Error registering device token during apple signin:", err?.message || err);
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
    platform: Joi.string().valid("android", "ios").required(),
    device_token: Joi.string().required(),
    app_version: Joi.string().optional(),
  });

  const { error, value } = schema.validate(req.body || {});
  if (error) {
    return res.json({ status: false, code: 202, message: error.details[0].message });
  }

  try {
    const { id_token, platform, device_token, app_version } = value;

    const verified = await verifyAppleIdToken({ idToken: id_token, platform });
    if (!verified.ok) {
      return res.json({ status: false, code: 401, message: verified.code, error: verified.error });
    }

    const { sub, email } = verified.data;

    let user = await userRepository.findUserByAppleSub(sub);
    if (!user && email) user = await userRepository.findUserByEmail(email);

    if (!user) {
      const uuid = uniqueGenerator.generateUniqueCode();
      user = await userRepository.createAppleUser({
        uuid,
        apple_sub: sub,
        email,
      });
    } else {
      const conflict = await userRepository.findOtherUserWithAppleSub(sub, user.uuid);
      if (conflict) {
        return res.json({ status: false, code: 409, message: "apple_account_already_linked" });
      }

      await userRepository.updateUserAppleFields(user.uuid, {
        apple_sub: sub,
        email,
      });

      user = await userRepository.getUserModelByUuid(user.uuid);
    }

    await userRepository.markUserVerifiedAndLogin(user.uuid);

    const auth_token = await upsertAuthToken(user);

    let viewer = await viewerRepository.getViewerDetail(user.uuid);
    if (!viewer) {
      const base = sanitizeBaseUsername(email || user.uuid || "user");
      const username = await ensureUniqueUsername(base, user.uuid);
      viewer = await viewerRepository.createViewer(
        user.uuid,
        null,
        null,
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
      message: "Apple sign-in successful!",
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

    const { id_token } = value;

    let verified = await verifyAppleIdToken({ idToken: id_token, platform: "ios" });
    if (!verified.ok) {
      verified = await verifyAppleIdToken({ idToken: id_token, platform: "android" });
    }

    if (!verified.ok) {
      return res.json({ status: false, code: 401, message: verified.code, error: verified.error });
    }

    const { sub, email } = verified.data;

    const user = await userRepository.getUserModelByUuid(currentUuid);
    if (!user) {
      return res.json({ status: false, code: 404, message: "User not found" });
    }

    const conflict = await userRepository.findOtherUserWithAppleSub(sub, currentUuid);
    if (conflict) {
      return res.json({ status: false, code: 409, message: "apple_account_already_linked" });
    }

    if (user.apple_sub && user.apple_sub !== sub) {
      return res.json({ status: false, code: 409, message: "apple_sub_mismatch" });
    }

    await userRepository.updateUserAppleFields(currentUuid, {
      apple_sub: sub,
      email,
    });

    const updated = await userRepository.getUserModelByUuid(currentUuid);
    return res.json({
      status: true,
      code: 200,
      message: "Apple account linked successfully!",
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

    await userRepository.updateUserAppleFields(currentUuid, {
      apple_sub: null,
    });

    const updated = await userRepository.getUserModelByUuid(currentUuid);

    return res.json({
      status: true,
      code: 200,
      message: "Apple account unlinked successfully!",
      user: updated,
    });
  } catch (err) {
    console.error(err);
    return res.json({ status: false, code: 500, message: "Server error" });
  }
};
