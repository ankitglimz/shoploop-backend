require("dotenv").config();
const Sellers = require("../models/seller/sellers");
const Users = require("../models/user/users");
const sequelize = require("../models/index");

class sellerRepository {
  async getSellerDetail(uuid) {
    const seller = await Sellers.findOne({ where: { uuid, is_deleted: 0 } });
    return seller ? seller.toJSON() : null;
  }

  async getSellerDetailById(sellerId) {
    const seller = await Sellers.findOne({
      where: { seller_id: sellerId, is_deleted: 0 },
    });
    return seller ? seller.toJSON() : null;
  }

  async getUsername(username) {
    return await Users.findOne({ where: { username } });
  }

  async getEmail(email) {
    return await Sellers.findOne({ where: { email, is_deleted: 0 } });
  }

  async createSeller(uuid, payload) {
    const t = await sequelize.transaction();
    try {
      const user = await Users.findOne({ where: { uuid } });
      if (!user) {
        await t.rollback();
        return { ok: false, code: 404, message: "User not found for supplied uuid" };
      }

      const seller = await Sellers.create(
        {
          user_id: user.user_id,
          uuid,
          username: payload.username,
          first_name: payload.first_name || null,
          last_name: payload.last_name || null,
          email: payload.email || null,
          mobile_no: user.mobile_no || null,
          business_name: payload.business_name || null,
          website_url: payload.website_url || null,
          bio: payload.bio || null,
          profile_image: payload.profile_image || null,
        },
        { transaction: t }
      );

      // Mark user as seller-like (reuse is_creator flag if you want seller as content publisher)
      // Keeping minimal: do not mutate user table here unless required.

      await t.commit();
      return { ok: true, data: seller };
    } catch (error) {
      await t.rollback();
      return { ok: false, code: 500, message: "Failed to create seller", error: error.message };
    }
  }

  async updateSeller(uuid, updateData) {
    const t = await sequelize.transaction();
    try {
      const seller = await Sellers.findOne({
        where: { uuid, is_deleted: 0 },
        transaction: t,
      });

      if (!seller) {
        await t.rollback();
        return { ok: false, code: 404, message: "Seller not found" };
      }

      const allowed = [
        "first_name",
        "last_name",
        "email",
        "business_name",
        "website_url",
        "bio",
        "profile_image",
      ];

      const updates = {};
      for (const k of allowed) {
        if (updateData[k] !== undefined) updates[k] = updateData[k];
      }

      await seller.update(updates, { transaction: t });
      await t.commit();
      return { ok: true, data: seller };
    } catch (error) {
      await t.rollback();
      return { ok: false, code: 500, message: "Failed to update seller", error: error.message };
    }
  }
}

module.exports = new sellerRepository();
