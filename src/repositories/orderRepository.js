require("dotenv").config();
const sequelize = require("../models/index");
const { Sequelize, QueryTypes, Op } = require("sequelize");
const Orders = require("../models/orders/orders");
const UserSubscription = require("../models/subscription/subscription");

exports.createOrder = async (
  user_id,
  uuid,
  content_id,
  playlist_id,
  amount,
  currency
) => {
  const t = await sequelize.transaction();
  try {
    console.log("Creating internal order record...");
    const order = await Orders.create(
      {
        user_id,
        uuid,
        content_id,
        playlist_id,
        status: "initiated",
      },
      { transaction: t }
    );

    await t.commit();
    console.log("Internal Order Created:", order.order_id);
    return { ok: true, order };
  } catch (error) {
    console.log("Error creating internal order:", error);
    await t.rollback();
    return { ok: false, error };
  }
};

exports.updateOrderStatus = async (order_id, status) => {
  try {
    const updated = await Orders.update({ status }, { where: { order_id } });
    return { ok: true, updated };
  } catch (error) {
    return { ok: false, error };
  }
};

exports.createSubscription = async (
  user_id,
  uuid,
  content_id,
  playlist_id,
  till
) => {
  try {
    const sub = await UserSubscription.create({
      user_id,
      uuid,
      content_id,
      playlist_id,
      subscription_on: new Date(),
      subscription_till: till,
    });
    return { ok: true, sub };
  } catch (error) {
    return { ok: false, error };
  }
};

exports.updateRazorpayOrderId = async (order_id, razorpay_order_id) => {
  try {
    await Orders.update({ razorpay_order_id }, { where: { order_id } });
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
};
