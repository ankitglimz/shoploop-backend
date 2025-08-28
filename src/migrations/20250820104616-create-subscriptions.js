"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("user_subscription", {
      subscription_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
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
        allowNull: true,
        references: {
          model: "content",
          key: "content_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      playlist_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: "playlist",
          key: "playlist_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      subscription_on: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },

      subscription_till: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    // Unique constraints to prevent duplicate subs for same target
    await queryInterface.addConstraint("user_subscription", {
      fields: ["user_id", "content_id"],
      type: "unique",
      name: "uq_user_subscription_user_content",
    });
    await queryInterface.addConstraint("user_subscription", {
      fields: ["user_id", "playlist_id"],
      type: "unique",
      name: "uq_user_subscription_user_playlist",
    });

    // Helpful indexes
    await queryInterface.addIndex("user_subscription", ["user_id"], {
      name: "idx_user_subscription_user_id",
    });
    await queryInterface.addIndex("user_subscription", ["uuid"], {
      name: "idx_user_subscription_uuid",
    });
    await queryInterface.addIndex("user_subscription", ["content_id"], {
      name: "idx_user_subscription_content_id",
    });
    await queryInterface.addIndex("user_subscription", ["playlist_id"], {
      name: "idx_user_subscription_playlist_id",
    });

    // Check constraint: exactly one of (content_id, playlist_id) must be present
    // Works on Postgres (Supabase).
    await queryInterface.addConstraint("user_subscription", {
      fields: ["content_id", "playlist_id"],
      type: "check",
      name: "chk_user_subscription_exactly_one_target",
      where: Sequelize.literal(
        "( (content_id IS NOT NULL AND playlist_id IS NULL) OR (content_id IS NULL AND playlist_id IS NOT NULL) )"
      ),
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeConstraint(
      "user_subscription",
      "chk_user_subscription_exactly_one_target"
    );
    await queryInterface.removeConstraint(
      "user_subscription",
      "uq_user_subscription_user_playlist"
    );
    await queryInterface.removeConstraint(
      "user_subscription",
      "uq_user_subscription_user_content"
    );

    await queryInterface.removeIndex(
      "user_subscription",
      "idx_user_subscription_playlist_id"
    );
    await queryInterface.removeIndex(
      "user_subscription",
      "idx_user_subscription_content_id"
    );
    await queryInterface.removeIndex(
      "user_subscription",
      "idx_user_subscription_uuid"
    );
    await queryInterface.removeIndex(
      "user_subscription",
      "idx_user_subscription_user_id"
    );

    await queryInterface.dropTable("user_subscription");
  },
};
