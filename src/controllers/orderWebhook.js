// controller/ordersWebhook.js
const crypto = require("crypto");
const Orders = require("../models/orders/orders");
const UserSubscription = require("../models/subscription/subscription");
const PlaylistDetails = require("../models/playlist/playlist_details");
const walletRepository = require("../repositories/walletRepository");

exports.handle = async (req, res) => {
  console.log("Webhook received");
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET; // set in Razorpay Dashboard
    const signature = req.headers["x-razorpay-signature"];
    const body = req.body; // raw Buffer
    console.log("Verifying webhook signature", body);

    const expected = crypto
      .createHmac("sha256", secret)
      .update(body)
      .digest("hex");
    if (expected !== signature) {
      console.log("Invalid signature:", expected, signature);
      return res.status(400).send("Invalid signature");
    }

    const event = JSON.parse(body.toString("utf8"));
    const type = event.event;

    console.log("Processing webhook event type:", type);
    // Helpful extracts
    const payment = event.payload?.payment?.entity || null;
    const order = event.payload?.order?.entity || null;

    const razorpay_order_id = payment?.order_id || order?.id || null;
    const razorpay_payment_id = payment?.id || null;

    // Find internal order by razorpay_order_id
    const internal = await Orders.findOne({ where: { razorpay_order_id } });
    if (!internal) {
      // Optionally log and 200 (webhooks must be idempotent)
      console.log(
        "Internal order not found for Razorpay Order ID:",
        razorpay_order_id
      );
      return res.json({ ok: true, message: "Order not found, ignoring" });
    }

    // Update helpers (don’t overwrite completed/refunded back to failed)
    const safeUpdate = async (patch) => {
      console.log("Updating order", internal.order_id, "with", patch);
      const orderUpdate = await Orders.update(
        { ...patch, updated_at: new Date() },
        { where: { order_id: internal.order_id } }
      );
      console.log("Order updated:", orderUpdate);
    };

    if (type === "payment.captured" || type === "order.paid") {
      // Success → complete + grant access (idempotent)
      await safeUpdate({
        status: "successful",
        razorpay_payment_id,
      });

      // Detect wallet top-up via notes on payment/order
      const isTopup =
        (payment?.notes && payment.notes.topup === "true") ||
        (order?.notes && order.notes.topup === "true");

      if (isTopup) {
        try {
          const amountSubunits = payment?.amount ?? order?.amount_paid ?? 0;
          const currency = payment?.currency || order?.currency || "INR";
          if (amountSubunits > 0) {
            await walletRepository.credit({
              user_id: internal.user_id,
              uuid: internal.uuid,
              amount_cents: amountSubunits,
              currency,
              idempotencyKey: razorpay_payment_id || `${razorpay_order_id}:paid`,
              ref_type: "razorpay",
              ref_id: razorpay_payment_id || razorpay_order_id,
            });
          }
        } catch (e) {
          console.error("Webhook wallet credit error:", e);
        }
        // For top-ups, do not create subscriptions
        return res.json({ ok: true });
      }

      const till = new Date();
      till.setDate(till.getDate() + 30);
      if (internal.playlist_id) {
        await UserSubscription.upsert({
          user_id: internal.user_id,
          uuid: internal.uuid,
          content_id: internal.content_id || null,
          playlist_id: internal.playlist_id || null, // or internal.playlist_id if you store it
          subscription_on: new Date(),
          subscription_till: till,
        });

        const playlistContent = await PlaylistDetails.findAll({
          where: { playlist_id: internal.playlist_id, is_deleted: 0 },
          attributes: ["content_id"],
        });

        const bulkData = playlistContent.map((item) => ({
          user_id: internal.user_id,
          uuid: internal.uuid,
          content_id: item.content_id,
          playlist_id: null,
          subscription_on: new Date(),
          subscription_till: till,
        }));

        if (bulkData.length > 0) {
          await UserSubscription.bulkCreate(bulkData, {
            updateOnDuplicate: ["subscription_till", "subscription_on"],
          });
        }
      }
      await UserSubscription.upsert({
        user_id: internal.user_id,
        uuid: internal.uuid,
        content_id: internal.content_id || null,
        playlist_id: internal.playlist_id || null,
        subscription_on: new Date(),
        subscription_till: till,
      });
    }

    if (type === "payment.failed") {
      console.log(
        "Marking order as failed for Razorpay Payment ID:",
        razorpay_payment_id
      );
      await safeUpdate({
        status: "failed",
        razorpay_payment_id,
      });
    }

    if (type === "refund.processed") {
      await safeUpdate({
        status: "refunded",
      });
    }

    return res.json({ ok: true });
  } catch (e) {
    console.log("Webhook handling error:", e);
    return res.status(500).json({ ok: false, error: e.message });
  }
};
