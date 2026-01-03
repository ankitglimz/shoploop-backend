require("dotenv").config({ path: "../.env" });

const fs = require("fs");

const API_BASE = "https://api.appstoreconnect.apple.com";

const ISSUER_ID = process.env.ASC_ISSUER_ID;
const KEY_ID = process.env.ASC_KEY_ID;
const P8_PATH = process.env.ASC_P8_PATH;
const BUNDLE_ID = process.env.APP_BUNDLE_ID;

const DELETE_ALL = process.env.DELETE_ALL === "1";
const DELETE_PREFIX = process.env.DELETE_PREFIX || "wallet_inr_";
const DRY_RUN = process.env.DRY_RUN === "1";

if (!ISSUER_ID || !KEY_ID || !P8_PATH || !BUNDLE_ID) {
  console.error(
    "Missing env. Required: ASC_ISSUER_ID, ASC_KEY_ID, ASC_P8_PATH, APP_BUNDLE_ID"
  );
  process.exit(1);
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function ascFetch(token, method, urlOrPath, body) {
  const url = urlOrPath.startsWith("http")
    ? urlOrPath
    : `${API_BASE}${urlOrPath}`;

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();

  // Basic rate-limit handling
  if (res.status === 429) {
    await sleep(1500);
    return ascFetch(token, method, urlOrPath, body);
  }

  if (!res.ok)
    throw new Error(`ASC ${method} ${urlOrPath} -> ${res.status}\n${text}`);
  return text ? JSON.parse(text) : {};
}

async function main() {
  const { SignJWT, importPKCS8 } = await import("jose");

  async function makeToken() {
    const p8 = fs.readFileSync(P8_PATH, "utf8");
    const key = await importPKCS8(p8, "ES256");

    return await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: KEY_ID, typ: "JWT" })
      .setIssuer(ISSUER_ID)
      .setAudience("appstoreconnect-v1")
      .setIssuedAt()
      .setExpirationTime("20m")
      .sign(key);
  }

  const token = await makeToken();

  // 1) Find appId by bundleId
  const apps = await ascFetch(
    token,
    "GET",
    `/v1/apps?filter[bundleId]=${encodeURIComponent(BUNDLE_ID)}&limit=1`
  );
  const appId = apps?.data?.[0]?.id;
  if (!appId) throw new Error(`App not found for bundleId=${BUNDLE_ID}`);

  // 2) List ALL IAPs (paginate)
  let all = [];
  let nextUrl = `${API_BASE}/v1/apps/${appId}/inAppPurchasesV2?limit=200`;

  while (nextUrl) {
    const page = await ascFetch(token, "GET", nextUrl);
    const rows = page?.data || [];
    all.push(
      ...rows.map((r) => ({
        id: r.id,
        productId: r?.attributes?.productId,
        name: r?.attributes?.name,
        state: r?.attributes?.state,
      }))
    );
    nextUrl = page?.links?.next || null; // may be null/undefined when done
  }

  if (!all.length) {
    console.log("No IAPs found for this app.");
    return;
  }

  // 3) Filter what to delete
  const targets = DELETE_ALL
    ? all
    : all.filter((x) => (x.productId || "").startsWith(DELETE_PREFIX));

  console.log(`Found total IAPs: ${all.length}`);
  console.log(
    DELETE_ALL
      ? `DELETE_ALL=1 -> Will delete ALL ${targets.length} IAPs`
      : `Will delete ${targets.length} IAPs with prefix "${DELETE_PREFIX}"`
  );

  if (!targets.length) {
    console.log("Nothing matched to delete.");
    return;
  }

  // 4) Show list
  for (const t of targets) {
    console.log(`- ${t.productId}  (${t.id})  ${t.name || ""}`);
  }

  if (DRY_RUN) {
    console.log("\nDRY_RUN=1 -> No deletions executed.");
    return;
  }

  // 5) Delete each IAP
  console.log("\nStarting deletions...\n");

  for (const t of targets) {
    try {
      await ascFetch(token, "DELETE", `/v2/inAppPurchases/${t.id}`);
      console.log(`✅ Deleted: ${t.productId} (${t.id})`);
      await sleep(250); // small pause to be gentle
    } catch (e) {
      console.error(`❌ Failed delete: ${t.productId} (${t.id})`);
      console.error(String(e.message));
    }
  }

  console.log("\nDone.");
}

main().catch((e) => {
  console.error(String(e.message || e));
  process.exit(1);
});
