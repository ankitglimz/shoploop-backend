"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.addColumn("user", "apple_sub", {
        type: Sequelize.STRING,
        allowNull: true,
      });
    } catch (e) { /* noop */ }

    try {
      await queryInterface.addIndex("user", ["apple_sub"], {
        name: "idx_user_apple_sub",
        unique: true,
      });
    } catch (e) { /* noop */ }
  },

  down: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.removeIndex("user", "idx_user_apple_sub");
    } catch (e) { /* noop */ }

    try {
      await queryInterface.removeColumn("user", "apple_sub");
    } catch (e) { /* noop */ }
  },
};
