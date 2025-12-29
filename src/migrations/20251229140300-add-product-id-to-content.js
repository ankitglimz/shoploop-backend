"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // 1) Add column nullable to allow backfill on existing rows
    await queryInterface.addColumn("content", "product_id", {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    // 2) Backfill using deterministic pattern: content_<content_id>
    await queryInterface.sequelize.query(
      `UPDATE content SET product_id = 'content_' || content_id::text WHERE product_id IS NULL;`
    );
    // 3) Add unique constraint (implicitly indexed)
    await queryInterface.addConstraint("content", {
      fields: ["product_id"],
      type: "unique",
      name: "uq_content_product_id",
    });
  },

  down: async (queryInterface, Sequelize) => {
    // Remove unique constraint and column
    try {
      await queryInterface.removeConstraint("content", "uq_content_product_id");
    } catch (e) {
      // ignore if it does not exist
    }
    await queryInterface.removeColumn("content", "product_id");
  },
};
