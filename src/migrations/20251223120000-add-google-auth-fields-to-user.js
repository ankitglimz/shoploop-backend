"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.addColumn("user", "firebase_uid", { type: Sequelize.STRING, allowNull: true });
    } catch (e) { /**/ }

    try {
      await queryInterface.addColumn("user", "google_sub", { type: Sequelize.STRING, allowNull: true });
    } catch (e) { /**/ }

    try {
      await queryInterface.changeColumn("user", "mobile_no", {
        type: Sequelize.STRING,
        allowNull: true,
        unique: true,
      });
    } catch (e) { /**/ }

    try {
      await queryInterface.addIndex("user", ["firebase_uid"], {
        name: "idx_user_firebase_uid",
        unique: true,
      });
    } catch (e) { /**/ }

    try {
      await queryInterface.addIndex("user", ["google_sub"], {
        name: "idx_user_google_sub",
        unique: true,
      });
    } catch (e) { /**/ }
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
