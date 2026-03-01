"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("seller_leads", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      full_name: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      brand_name: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      instagram_handle: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      email: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      phone_no: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      city_state: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      website: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      sell_as: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      sell_as_other: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      top_skus: {
        type: Sequelize.JSONB,
        allowNull: true,
        defaultValue: Sequelize.literal("'[]'::jsonb"),
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable("seller_leads");
  },
};
