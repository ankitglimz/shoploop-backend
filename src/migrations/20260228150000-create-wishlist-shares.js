"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("wishlist_shares", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      wishlist_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "wishlist",
          key: "wishlist_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      share_token: {
        type: Sequelize.TEXT,
        allowNull: false,
        unique: true,
      },
      is_active: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      created_by_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: "user",
          key: "uuid",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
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

    await queryInterface.addConstraint("wishlist_shares", {
      fields: ["wishlist_id"],
      type: "unique",
      name: "unique_wishlist_share_per_wishlist",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint(
      "wishlist_shares",
      "unique_wishlist_share_per_wishlist"
    );
    await queryInterface.dropTable("wishlist_shares");
  },
};
