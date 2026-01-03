const path = require("path");
require("dotenv").config({ path: "../.env" });
const fs = require("fs");

// Node 22 has global fetch
const API_BASE = "https://api.appstoreconnect.apple.com";

const ISSUER_ID = process.env.ASC_ISSUER_ID;
const KEY_ID = process.env.ASC_KEY_ID;
const P8_PATH = process.env.ASC_P8_PATH;
const BUNDLE_ID = process.env.APP_BUNDLE_ID;

const BASE_TERRITORY = (process.env.BASE_TERRITORY || "IND").toUpperCase();
const LOCALE = process.env.LOCALE || "en-US";
const PRODUCT_PREFIX = process.env.PRODUCT_PREFIX || "wallet_";

const META_OUT_PATH =
  process.env.META_OUT_PATH || path.join(__dirname, "iap_metadata.json");

const CREATE_LOCALIZATION = (process.env.CREATE_LOCALIZATION ?? "1") === "1";
const SET_PRICE_SCHEDULE = (process.env.SET_PRICE_SCHEDULE ?? "1") === "1";

console.log("ASC_ISSUER_ID:", ISSUER_ID);
console.log("ASC_KEY_ID:", KEY_ID);
console.log("ASC_P8_PATH:", P8_PATH);
console.log("APP_BUNDLE_ID:", BUNDLE_ID);
console.log("BASE_TERRITORY:", BASE_TERRITORY);
console.log("LOCALE:", LOCALE);
console.log("PRODUCT_PREFIX:", PRODUCT_PREFIX);
console.log("META_OUT_PATH:", META_OUT_PATH);
console.log("CREATE_LOCALIZATION:", CREATE_LOCALIZATION);
console.log("SET_PRICE_SCHEDULE:", SET_PRICE_SCHEDULE);

if (!ISSUER_ID || !KEY_ID || !P8_PATH || !BUNDLE_ID) {
  console.error(
    "Missing env. Required: ASC_ISSUER_ID, ASC_KEY_ID, ASC_P8_PATH, APP_BUNDLE_ID"
  );
  process.exit(1);
}

const toAmount = (n) => String(n).padStart(3, "0");

function parseCustomerPriceToNumber(customerPrice) {
  // customerPrice may look like "₹10.00" or "INR 10.00"
  if (customerPrice == null) return null;
  const m = String(customerPrice).match(/(\d+(\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

async function ascFetch(token, method, pathOrUrl, body) {
  const url = pathOrUrl.startsWith("http")
    ? pathOrUrl
    : `${API_BASE}${pathOrUrl}`;

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  if (!res.ok)
    throw new Error(`ASC ${method} ${pathOrUrl} -> ${res.status}\n${text}`);
  return text ? JSON.parse(text) : {};
}

async function main() {
  // ✅ jose is ESM-only; load dynamically in CJS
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

  async function getAppId(token) {
    const out = await ascFetch(
      token,
      "GET",
      `/v1/apps?filter[bundleId]=${encodeURIComponent(BUNDLE_ID)}&limit=1`
    );
    const appId = out?.data?.[0]?.id;
    if (!appId) throw new Error(`App not found for bundleId=${BUNDLE_ID}`);
    return appId;
  }

  async function listExistingIaps(token, appId) {
    // Paginate in case you have many IAPs
    const all = [];
    let nextUrl = `${API_BASE}/v1/apps/${appId}/inAppPurchasesV2?limit=200`;

    while (nextUrl) {
      const page = await ascFetch(token, "GET", nextUrl);
      for (const r of page?.data || []) {
        all.push({
          id: r.id,
          productId: r?.attributes?.productId,
          name: r?.attributes?.name,
          state: r?.attributes?.state,
        });
      }
      nextUrl = page?.links?.next || null;
    }
    return all;
  }

  async function createIap(token, appId, amount) {
    const productId = `${PRODUCT_PREFIX}${toAmount(amount)}`;
    const name = `Wallet Top-up ₹${amount}`;

    const payload = {
      data: {
        type: "inAppPurchases",
        attributes: {
          name,
          productId,
          inAppPurchaseType: "CONSUMABLE",
        },
        relationships: {
          app: { data: { type: "apps", id: appId } },
        },
      },
    };

    const created = await ascFetch(
      token,
      "POST",
      `/v2/inAppPurchases`,
      payload
    );
    const iapId = created?.data?.id;
    if (!iapId) throw new Error(`Failed to create IAP for ${productId}`);
    return { iapId, productId };
  }

  async function createLocalization(token, iapId, amount) {
    const payload = {
      data: {
        type: "inAppPurchaseLocalizations",
        attributes: {
          locale: LOCALE,
          name: `Wallet Top-up ₹${amount}`,
          description: `Add ₹${amount} to your wallet balance.`,
        },
        relationships: {
          inAppPurchaseV2: { data: { type: "inAppPurchases", id: iapId } },
        },
      },
    };
    await ascFetch(token, "POST", `/v1/inAppPurchaseLocalizations`, payload);
  }

  async function findPricePointId(token, iapId, desiredInr) {
    const out = await ascFetch(
      token,
      "GET",
      `/v2/inAppPurchases/${iapId}/pricePoints?filter[territory]=${BASE_TERRITORY}&limit=200`
    );

    for (const pp of out?.data || []) {
      const customerPrice = pp?.attributes?.customerPrice;
      const n = parseCustomerPriceToNumber(customerPrice);
      if (n === desiredInr) return pp.id;
    }
    return null;
  }

  async function setBasePriceSchedule(token, iapId, pricePointId) {
    const payload = {
      data: {
        type: "inAppPurchasePriceSchedules",
        relationships: {
          inAppPurchase: { data: { type: "inAppPurchases", id: iapId } },
          baseTerritory: { data: { type: "territories", id: BASE_TERRITORY } },
          manualPrices: {
            data: [{ type: "inAppPurchasePrices", id: "${newprice-0}" }],
          },
        },
      },
      included: [
        {
          id: "${newprice-0}",
          type: "inAppPurchasePrices",
          attributes: { startDate: null, endDate: null },
          relationships: {
            inAppPurchasePricePoint: {
              data: { type: "inAppPurchasePricePoints", id: pricePointId },
            },
          },
        },
      ],
    };

    await ascFetch(token, "POST", `/v1/inAppPurchasePriceSchedules`, payload);
  }

  // -----------------------
  // RUN
  // -----------------------
  const token = await makeToken();
  const appId = await getAppId(token);

  const existingIaps = await listExistingIaps(token, appId);
  const existingByProductId = new Map(
    existingIaps.filter((x) => x.productId).map((x) => [x.productId, x])
  );

  // Metadata catalog we save locally for backend use
  const meta = {
    generatedAt: new Date().toISOString(),
    bundleId: BUNDLE_ID,
    baseTerritory: BASE_TERRITORY,
    locale: LOCALE,
    productPrefix: PRODUCT_PREFIX,
    products: {}, // { [productId]: { credits, amountInr, type, ... } }
  };

  for (let amount = 5; amount <= 150; amount += 5) {
    const productId = `${PRODUCT_PREFIX}${toAmount(amount)}`;

    // Always store metadata even if product already exists
    meta.products[productId] = {
      credits: amount, // your wallet credit mapping
      amountInr: amount, // for India only; keep credits primary
      currencyHint: "INR",
      iapType: "CONSUMABLE",
      group: "wallet_topup",
      displayName: `Wallet Top-up ₹${amount}`,
      sortOrder: amount,
      status: existingByProductId.has(productId) ? "EXISTS" : "NEW",
    };

    if (existingByProductId.has(productId)) {
      console.log(`SKIP (exists): ${productId}`);
      continue;
    }

    try {
      console.log(`\nCreating: ${productId} (₹${amount})`);
      const { iapId } = await createIap(token, appId, amount);

      // Save created id into metadata
      meta.products[productId].iapId = iapId;

      if (CREATE_LOCALIZATION) {
        try {
          await createLocalization(token, iapId, amount);
        } catch (e) {
          // Your key might not allow this (403); keep going
          console.log(
            `  Localization warn: ${String(e.message).split("\n")[0]}`
          );
        }
      }

      if (SET_PRICE_SCHEDULE) {
        const pricePointId = await findPricePointId(token, iapId, amount);
        if (!pricePointId) {
          console.log(
            `  ❌ No ${BASE_TERRITORY} price point found for ₹${amount}. Skipping price schedule.`
          );
          meta.products[productId].priceScheduleSet = false;
          meta.products[productId].note = "No matching price point";
          continue;
        }

        try {
          await setBasePriceSchedule(token, iapId, pricePointId);
          console.log(`  ✅ Created + priced: ${productId} (₹${amount})`);
          meta.products[productId].priceScheduleSet = true;
          meta.products[productId].pricePointId = pricePointId;
        } catch (e) {
          console.log(
            `  Price schedule warn: ${String(e.message).split("\n")[0]}`
          );
          meta.products[productId].priceScheduleSet = false;
          meta.products[productId].note =
            "Price schedule API forbidden or failed";
        }
      } else {
        console.log(
          `  ✅ Created (pricing skipped by SET_PRICE_SCHEDULE=0): ${productId}`
        );
        meta.products[productId].priceScheduleSet = false;
      }
    } catch (e) {
      console.error(`  ❌ Failed ₹${amount}:\n`, String(e.message));
      meta.products[productId].status = "FAILED_CREATE";
      meta.products[productId].error = String(e.message);
    }
  }

  fs.writeFileSync(META_OUT_PATH, JSON.stringify(meta, null, 2), "utf8");
  console.log("\nSaved metadata to:", META_OUT_PATH);
  console.log("Done.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
