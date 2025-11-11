"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("device_tokens").catch(() => null);
    if (!table) {
      await queryInterface.createTable("device_tokens", {
        id: {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          primaryKey: true,
        },
        user_uuid: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "user", key: "uuid" },
          onUpdate: "CASCADE",
          onDelete: "CASCADE",
        },
        platform: {
          type: Sequelize.ENUM("android", "ios", "web"),
          allowNull: false,
        },
        token: {
          type: Sequelize.STRING(512),
          allowNull: false,
          unique: true,
        },
        endpoint_arn: {
          type: Sequelize.STRING(2048),
          allowNull: true,
        },
        app_version: {
          type: Sequelize.STRING(64),
          allowNull: true,
        },
        last_seen_at: {
          type: Sequelize.DATE,
          allowNull: true,
        },
        is_deleted: {
          type: Sequelize.INTEGER,
          defaultValue: 0,
        },
        created_at: {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: Sequelize.fn("NOW"),
        },
        updated_at: {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: Sequelize.fn("NOW"),
        },
      });

      await queryInterface.addIndex("device_tokens", ["user_uuid", "platform"]);
      return;
    }

    // Table exists: ensure migration from user_id -> user_uuid
    if (!table.user_uuid) {
      await queryInterface.addColumn("device_tokens", "user_uuid", {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "user", key: "uuid" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      });
    }

    if (table.user_id) {
      await queryInterface.sequelize.query(`
        UPDATE device_tokens dt
        SET user_uuid = u.uuid
        FROM "user" u
        WHERE dt.user_id = u.user_id AND dt.user_uuid IS NULL
      `);

      await queryInterface.changeColumn("device_tokens", "user_uuid", {
        type: Sequelize.UUID,
        allowNull: false,
      });

      await queryInterface.removeColumn("device_tokens", "user_id");
    } else {
      await queryInterface
        .changeColumn("device_tokens", "user_uuid", { type: Sequelize.UUID, allowNull: false })
        .catch(() => {});
    }

    // Ensure the index exists
    await queryInterface.addIndex("device_tokens", ["user_uuid", "platform"]).catch(() => {});
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("device_tokens");
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_device_tokens_platform";');
  },
};

