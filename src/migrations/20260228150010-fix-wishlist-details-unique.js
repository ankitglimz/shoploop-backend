"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // Remove old constraint (user_id, content_id)
    await queryInterface.removeConstraint(
      "wishlist_details",
      "unique_user_content"
    );

    // Add new constraint (wishlist_id, content_id)
    await queryInterface.addConstraint("wishlist_details", {
      fields: ["wishlist_id", "content_id"],
      type: "unique",
      name: "unique_wishlist_content",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint(
      "wishlist_details",
      "unique_wishlist_content"
    );

    await queryInterface.addConstraint("wishlist_details", {
      fields: ["user_id", "content_id"],
      type: "unique",
      name: "unique_user_content",
    });
  },
};
