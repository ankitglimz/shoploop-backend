/**
 * Push Notification Service using AWS SNS
 * Supports iOS (APNS) and Android/Web (GCM/FCM) via SNS Platform Applications
 */
const { SNSClient, CreatePlatformEndpointCommand, PublishCommand, SetEndpointAttributesCommand } = require("@aws-sdk/client-sns");

const sns = new SNSClient({ region: process.env.AWS_REGION });

function getPlatformArn(platform) {
  if (platform === "ios") return process.env.SNS_PLATFORM_ARN_IOS;
  // Treat web as android/FCM if using FCM web tokens via SNS GCM app
  return process.env.SNS_PLATFORM_ARN_ANDROID;
}

async function ensureEndpointArn({ platform, token, attributes = {} }) {
  const PlatformApplicationArn = getPlatformArn(platform);
  if (!PlatformApplicationArn) {
    return { ok: false, code: "sns/platform-arn-missing" };
  }
  try {
    const cmd = new CreatePlatformEndpointCommand({
      PlatformApplicationArn,
      Token: token,
      Attributes: attributes,
    });
    const res = await sns.send(cmd);
    const EndpointArn = res.EndpointArn;
    // ensure it's enabled
    await sns.send(new SetEndpointAttributesCommand({
      EndpointArn,
      Attributes: { Enabled: "true" },
    }));
    return { ok: true, endpointArn: EndpointArn };
  } catch (e) {
    return { ok: false, code: e.name || e.code || "sns_error", error: e };
  }
}

async function publishToEndpoint(endpointArn, platform, { title, body, data = {} }) {
  // Build platform-specific JSON per SNS requirements
  const gcm = {
    notification: title || body ? { title, body } : undefined,
    data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    android: { priority: "high" },
  };
  const apnsPayload = {
    aps: { alert: { title, body }, sound: "default" },
    data,
  };

  const message = {
    default: body || title || "",
    GCM: JSON.stringify({ to: undefined, data: gcm.data, notification: gcm.notification, priority: "high" }),
    APNS: JSON.stringify(apnsPayload),
    APNS_SANDBOX: JSON.stringify(apnsPayload),
  };

  const cmd = new PublishCommand({
    TargetArn: endpointArn,
    Message: JSON.stringify(message),
    MessageStructure: "json",
  });

  try {
    const res = await sns.send(cmd);
    return { ok: true, id: res.MessageId };
  } catch (e) {
    const name = e.name || e.code;
    const invalid = name === "EndpointDisabledException" || name === "InvalidParameter";
    return { ok: false, code: name || "sns_error", invalid };
  }
}

module.exports = { ensureEndpointArn, publishToEndpoint };
