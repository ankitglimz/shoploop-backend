"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("blocks", {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.literal("gen_random_uuid()"),
      },

      blocker_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      blocked_uuid: {
        type: Sequelize.UUID,
        allowNull: true,
      },

      block_type: {
        type: Sequelize.ENUM("USER", "CREATOR", "CONTENT"),
        allowNull: false,
      },

      blocked_content_id: {
        type: Sequelize.BIGINT,
        allowNull: true,
      },

      reason: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },

      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
    });

    /* ---------------- Foreign Keys ---------------- */

    await queryInterface.addConstraint("blocks", {
      fields: ["blocker_uuid"],
      type: "foreign key",
      name: "fk_blocks_blocker_uuid",
      references: {
        table: "user",
        field: "uuid",
      },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    });

    await queryInterface.addConstraint("blocks", {
      fields: ["blocked_uuid"],
      type: "foreign key",
      name: "fk_blocks_blocked_uuid",
      references: {
        table: "user",
        field: "uuid",
      },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    });

    /* ---------------- Indexes ---------------- */

    await queryInterface.addIndex("blocks", ["blocker_uuid"]);
    await queryInterface.addIndex("blocks", ["blocked_uuid"]);
    await queryInterface.addIndex("blocks", ["blocked_content_id"]);

    await queryInterface.addConstraint("blocks", {
      fields: [
        "blocker_uuid",
        "blocked_uuid",
        "block_type",
        "blocked_content_id",
      ],
      type: "unique",
      name: "uq_blocks_unique_block",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("blocks");

    // ENUM cleanup (important for Postgres)
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_blocks_block_type";'
    );
  },
};
