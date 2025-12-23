"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add columns (nullable)
    await queryInterface.addColumn("user", "firebase_uid", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await queryInterface.addColumn("user", "google_sub", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    // Make mobile_no nullable for Google-only accounts
    await queryInterface.changeColumn("user", "mobile_no", {
      type: Sequelize.STRING,
      allowNull: true,
      unique: true,
    });

    // Index/uniqueness (use indexes to avoid DB-specific partial unique constraints)
    await queryInterface.addIndex("user", ["firebase_uid"], {
      name: "idx_user_firebase_uid",
      unique: true,
    });

    await queryInterface.addIndex("user", ["google_sub"], {
      name: "idx_user_google_sub",
      unique: true,
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex("user", "idx_user_google_sub");
    await queryInterface.removeIndex("user", "idx_user_firebase_uid");

    await queryInterface.changeColumn("user", "mobile_no", {
      type: Sequelize.STRING,
      allowNull: false,
      unique: true,
    });

    await queryInterface.removeColumn("user", "google_sub");
    await queryInterface.removeColumn("user", "firebase_uid");
  },
};
