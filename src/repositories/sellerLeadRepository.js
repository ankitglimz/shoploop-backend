const SellerLeads = require("../models/seller/sellerLeads");

class sellerLeadRepository {
  async createLead(payload) {
    try {
      const lead = await SellerLeads.create(payload);
      return { ok: true, data: lead };
    } catch (error) {
      return {
        ok: false,
        code: 500,
        message: "Failed to create seller lead",
        error: error.message,
      };
    }
  }

  async listLeads(page = 1, limit = 20) {
    try {
      const offset = (page - 1) * limit;
      const { count, rows } = await SellerLeads.findAndCountAll({
        order: [["created_at", "DESC"]],
        limit,
        offset,
      });
      return {
        ok: true,
        data: rows,
        pagination: {
          total: count,
          page,
          limit,
          totalPages: Math.ceil(count / limit),
        },
      };
    } catch (error) {
      return {
        ok: false,
        code: 500,
        message: "Failed to list seller leads",
        error: error.message,
      };
    }
  }
}

module.exports = new sellerLeadRepository();
