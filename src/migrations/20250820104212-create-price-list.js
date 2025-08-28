"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("price_list", {
      price_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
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

      creator_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "creator",
          key: "creator_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      uuid: {
        type: Sequelize.UUID, // keeping as STRING to match your model
        allowNull: true,
        references: {
          model: "user",
          key: "uuid",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      price: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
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
    await queryInterface.addIndex("price_list", ["content_id"], {
      name: "idx_price_list_content_id",
    });
    await queryInterface.addIndex("price_list", ["creator_id"], {
      name: "idx_price_list_creator_id",
    });
    await queryInterface.addIndex("price_list", ["uuid"], {
      name: "idx_price_list_uuid",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex("price_list", "idx_price_list_uuid");
    await queryInterface.removeIndex("price_list", "idx_price_list_creator_id");
    await queryInterface.removeIndex("price_list", "idx_price_list_content_id");
    await queryInterface.dropTable("price_list");
  },
};
