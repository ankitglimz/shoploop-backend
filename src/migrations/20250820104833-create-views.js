"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("views", {
      view_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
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

    // Helpful indexes
    await queryInterface.addIndex("views", ["content_id"], {
      name: "idx_views_content_id",
    });
    await queryInterface.addIndex("views", ["user_id"], {
      name: "idx_views_user_id",
    });
    await queryInterface.addIndex("views", ["uuid"], {
      name: "idx_views_uuid",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex("views", "idx_views_uuid");
    await queryInterface.removeIndex("views", "idx_views_user_id");
    await queryInterface.removeIndex("views", "idx_views_content_id");
    await queryInterface.dropTable("views");
  },
};
