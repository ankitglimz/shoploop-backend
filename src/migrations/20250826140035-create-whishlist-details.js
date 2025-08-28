"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("whishlist_details", {
      whishlist_id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        allowNull: false,
        references: {
          model: "whishlist", // must match your users table name
          key: "whishlist_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "user", // must match your users table name
          key: "user_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      uuid: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: "user", // same users table
          key: "uuid",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      content_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "content", // must match your content table name
          key: "content_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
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
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("whishlist_details");
  },
};
