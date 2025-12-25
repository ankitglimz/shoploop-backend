'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('orders', 'apple_original_transaction_id', {
      type: Sequelize.TEXT,
      allowNull: true,
      unique: true,
      comment: 'The original transaction ID from Apple StoreKit'
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('orders', 'apple_original_transaction_id');
  }
};
