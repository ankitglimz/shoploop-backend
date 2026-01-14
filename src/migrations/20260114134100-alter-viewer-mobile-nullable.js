"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Allow NULL for viewer.mobile_no to support accounts without phone numbers (e.g., Google sign-in)
    await queryInterface.changeColumn("viewer", "mobile_no", {
      type: Sequelize.STRING,
      allowNull: true,
      unique: true,
      references: {
        model: "user",
        key: "mobile_no",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    });
  },

  down: async (queryInterface, Sequelize) => {
    // Revert to NOT NULL if needed
    await queryInterface.changeColumn("viewer", "mobile_no", {
      type: Sequelize.STRING,
      allowNull: false,
      unique: true,
      references: {
        model: "user",
        key: "mobile_no",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    });
  },
};
