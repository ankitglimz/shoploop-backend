"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("user_auth", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },

      user_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: "user",
          key: "user_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      uuid: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: "user",
          key: "uuid",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      auth_token: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      last_login: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },

      status: {
        type: Sequelize.INTEGER,
        defaultValue: 1,
      },

      is_deleted: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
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

    // Indexes for faster lookups
    await queryInterface.addIndex("user_auth", ["user_id"], {
      name: "idx_user_auth_user_id",
    });
    await queryInterface.addIndex("user_auth", ["uuid"], {
      name: "idx_user_auth_uuid",
    });
    await queryInterface.addIndex("user_auth", ["auth_token"], {
      name: "idx_user_auth_auth_token",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex("user_auth", "idx_user_auth_auth_token");
    await queryInterface.removeIndex("user_auth", "idx_user_auth_uuid");
    await queryInterface.removeIndex("user_auth", "idx_user_auth_user_id");
    await queryInterface.dropTable("user_auth");
  },
};
