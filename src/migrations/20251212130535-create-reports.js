"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("reports", {
      id: {
        type: Sequelize.UUID,
        allowNull: false,
        primaryKey: true,
        defaultValue: Sequelize.literal("gen_random_uuid()"),
      },

      reporter_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
      },

      reported_uuid: {
        type: Sequelize.UUID,
        allowNull: true,
      },

      content_id: {
        type: Sequelize.BIGINT,
        allowNull: true,
      },

      comment_id: {
        type: Sequelize.BIGINT,
        allowNull: true,
      },

      report_type: {
        type: Sequelize.ENUM("CONTENT", "COMMENT", "USER", "CREATOR"),
        allowNull: false,
      },

      category: {
        type: Sequelize.ENUM(
          "ABUSE",
          "SPAM",
          "COPYRIGHT",
          "NSFW",
          "MISLEADING"
        ),
        allowNull: false,
      },

      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      evidence: {
        type: Sequelize.JSONB,
        allowNull: true,
      },

      status: {
        type: Sequelize.ENUM("PENDING", "REVIEWED", "ACTION_TAKEN", "REJECTED"),
        allowNull: false,
        defaultValue: "PENDING",
      },

      admin_notes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },

      resolved_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    /* ---------------- Foreign Keys ---------------- */

    await queryInterface.addConstraint("reports", {
      fields: ["reporter_uuid"],
      type: "foreign key",
      name: "fk_reports_reporter_uuid",
      references: {
        table: "user",
        field: "uuid",
      },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    });

    await queryInterface.addConstraint("reports", {
      fields: ["reported_uuid"],
      type: "foreign key",
      name: "fk_reports_reported_uuid",
      references: {
        table: "user",
        field: "uuid",
      },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
    });

    /* ---------------- Indexes ---------------- */

    await queryInterface.addIndex("reports", ["status"]);
    await queryInterface.addIndex("reports", ["content_id"]);
    await queryInterface.addIndex("reports", ["comment_id"]);
    await queryInterface.addIndex("reports", ["reported_uuid"]);
    await queryInterface.addIndex("reports", ["report_type"]);
    await queryInterface.addIndex("reports", ["category"]);
    await queryInterface.addIndex("reports", ["created_at"]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("reports");

    /* ---------------- ENUM cleanup (Postgres) ---------------- */

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_reports_report_type";'
    );
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_reports_category";'
    );
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_reports_status";'
    );
  },
};
