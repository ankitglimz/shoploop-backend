const razorpay = require("../config/razorpay");
const crypto = require("crypto");
const orderRepository = require("../repositories/orderRepository");
const userRepository = require("../repositories/userRepository");
const walletRepository = require("../repositories/walletRepository");

exports.createRazorpayOrder = async (req, res) => {
  try {
    const { amount, currency, content_id, playlist_id } = req.body;
    const uuid = req.headers["uuid"];
    const { user_id } = await userRepository.findUserByUUID(uuid); // from auth middleware

    const { order } = await orderRepository.createOrder(
      user_id,
      uuid,
      content_id,
      playlist_id,
      amount,
      currency
    );

    const isTopup = Boolean(req.body?.wallet_topup) || Boolean(req.body?.topup);
    const options = {
      amount: amount * 100, // paise
      currency,
      receipt: `order_rcptid_${order.order_id}`,
      notes: isTopup ? { topup: "true" } : undefined,
    };

    const razorOrder = await razorpay.orders.create(options);

    await orderRepository.updateRazorpayOrderId(order.order_id, razorOrder.id);
    console.log("Razorpay Order Created:", razorOrder);
    console.log("Internal Order Created:", order.order_id);
    return res.json({
      status: true,
      message: "Razorpay order created",
      data: razorOrder,
      order_id: order.order_id,
    });
  } catch (error) {
    return res.status(500).json({ status: false, error: error.message });
  }
};

exports.verifyPayment = async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      order_id,
      content_id,
      playlist_id,
    } = req.body;

    console.log("Verifying payment for Order ID:", order_id);

    // 1️⃣ Verify the signature
    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      const failed = await orderRepository.updateOrderStatus(
        order_id,
        "failed"
      );
      if (failed.ok) {
        console.log(
          "Order marked as failed due to signature mismatch:",
          order_id
        );
      } else {
        console.log(
          "Failed to update order status after signature mismatch:",
          failed.error
        );
      }
      return res.status(400).json({
        status: false,
        message: "Invalid payment signature",
      });
    }

    // 2️⃣ Fetch the payment details from Razorpay
    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    // Also fetch the order to read notes (e.g., top-up flag)
    let rOrder = null;
    try {
      rOrder = await razorpay.orders.fetch(razorpay_order_id);
    } catch (_) {}
    console.log("Razorpay payment status:", payment.status);

    /**
     * Razorpay possible statuses:
     * created → authorized → captured → refunded / failed
     * So we can map them to your enum values accordingly.
     */
    const statusMap = {
      created: "initiated",
      authorized: "processing",
      captured: "successful",
      failed: "failed",
      refunded: "refunded",
    };

    const mappedStatus = statusMap[payment.status] || "initiated";
    console.log("Mapped order status:", mappedStatus);
    // 3️⃣ Update order table with all details from Razorpay
    const update = await orderRepository.updateOrderStatus(
      order_id,
      mappedStatus
    );

    if (update.ok === false) {
      console.error("Failed to update order status:", update.error);
    }

    // 4️⃣ If the payment was captured (success), either credit wallet (top-up) or create subscription
    if (payment.status === "captured") {
      const uuid = req.headers["uuid"];
      const { user_id } = await userRepository.findUserByUUID(uuid);

      const isTopup =
        Boolean(req.body?.wallet_topup) ||
        Boolean(req.body?.topup) ||
        (payment?.notes && payment.notes.topup === "true") ||
        (rOrder?.notes && rOrder.notes.topup === "true");
      if (isTopup) {
        try {
          const amountSubunits = payment.amount; // Razorpay returns subunits (e.g., paise)
          const currency = payment.currency || (req.body?.currency || "INR");
          const creditResult = await walletRepository.credit({
            user_id,
            uuid,
            amount_cents: amountSubunits,
            currency,
            idempotencyKey: razorpay_payment_id,
            ref_type: "razorpay",
            ref_id: razorpay_payment_id,
          });
          return res.json({
            status: true,
            message: "Payment verified and wallet credited",
            razorpay_status: payment.status,
            wallet_balance_cents: creditResult.balance_cents,
            wallet_transaction_id: creditResult.transaction.wallet_transaction_id,
          });
        } catch (e) {
          console.error("Wallet credit error after capture:", e);
          // Fallback to success response without credit (idempotent retries can fix)
          return res.json({
            status: true,
            message: "Payment verified (wallet credit pending)",
            razorpay_status: payment.status,
          });
        }
      } else {
        const subscriptionTill = new Date();
        subscriptionTill.setDate(subscriptionTill.getDate() + 30);

        await orderRepository.createSubscription(
          user_id,
          uuid,
          content_id || null,
          playlist_id || null,
          subscriptionTill
        );

        return res.json({
          status: true,
          message: "Payment verified and subscription activated",
          razorpay_status: payment.status,
        });
      }
    }

    // 5️⃣ For any other state (authorized, failed, refunded)
    return res.json({
      status: true,
      message: `Payment verified with status '${payment.status}'.`,
      razorpay_status: payment.status,
    });
  } catch (error) {
    console.error("Payment verification error:", error);
    return res.status(500).json({ status: false, error: error.message });
  }
};
