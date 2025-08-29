"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("whishlist_details", {
      whishlist_id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        allowNull: false,
        primaryKey: true, // ✅ must be primary key
        references: {
          model: "whishlist",
          key: "whishlist_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "user",
          key: "user_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      uuid: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: "user",
          key: "uuid",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      content_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "content",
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

    // ✅ Add composite unique constraint
    await queryInterface.addConstraint("whishlist_details", {
      fields: ["user_id", "content_id"],
      type: "unique",
      name: "unique_user_content", // custom constraint name
    });
  },

  async down(queryInterface, Sequelize) {
    // Drop unique constraint before dropping table
    await queryInterface.removeConstraint(
      "whishlist_details",
      "unique_user_content"
    );
    await queryInterface.dropTable("whishlist_details");
  },
};
