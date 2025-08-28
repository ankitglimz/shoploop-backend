"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("user_otps", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },

      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "user", // references user.uuid
          key: "user_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      uuid: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: "user", // references user.uuid
          key: "uuid",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      otp_code: {
        type: Sequelize.STRING(10),
        allowNull: false,
      },

      expires_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      auth_token: {
        type: Sequelize.STRING(255),
        allowNull: true,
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
    await queryInterface.addIndex("user_otps", ["user_id"], {
      name: "idx_user_otps_user_id",
    });
    await queryInterface.addIndex("user_otps", ["uuid"], {
      name: "idx_user_otps_uuid",
    });
    await queryInterface.addIndex("user_otps", ["otp_code"], {
      name: "idx_user_otps_otp_code",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex("user_otps", "idx_user_otps_otp_code");
    await queryInterface.removeIndex("user_otps", "idx_user_otps_uuid");
    await queryInterface.removeIndex("user_otps", "idx_user_otps_user_id");
    await queryInterface.dropTable("user_otps");
  },
};
