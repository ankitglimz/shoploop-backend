"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("whishlist", {
      whishlist_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      whishlist_name: {
        type: Sequelize.TEXT,
        allowNull: false,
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

    // ✅ Add composite unique constraint
    await queryInterface.addConstraint("whishlist", {
      fields: ["whishlist_name", "user_id"],
      type: "unique",
      name: "unique_whishlist_user", // custom constraint name
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("whishlist");
  },
};
