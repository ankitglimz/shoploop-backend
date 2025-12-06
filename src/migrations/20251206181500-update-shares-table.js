"use strict";

module.exports = {
    async up(queryInterface, Sequelize) {
        // 1. Make content_id nullable
        await queryInterface.changeColumn("shares", "content_id", {
            type: Sequelize.INTEGER,
            allowNull: true,
            references: {
                model: "content",
                key: "content_id",
            },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
        });

        // 2. Add creator_id column
        await queryInterface.addColumn("shares", "creator_id", {
            type: Sequelize.INTEGER,
            allowNull: true,
            references: {
                model: "creator",
                key: "creator_id",
            },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
        });

        // 3. Add wishlist_id column
        await queryInterface.addColumn("shares", "wishlist_id", {
            type: Sequelize.INTEGER,
            allowNull: true,
            references: {
                model: "wishlist",
                key: "wishlist_id",
            },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
        });
    },

    async down(queryInterface, Sequelize) {
        // Revert changes
        await queryInterface.removeColumn("shares", "wishlist_id");
        await queryInterface.removeColumn("shares", "creator_id");

        // Note: Reverting content_id to NOT NULL might fail if there are nulls, 
        // so we just set it back to integer but keep nullable or handle data cleanup if needed.
        // Ideally we would delete rows where content_id is null before setting allow null false.
        await queryInterface.sequelize.query('DELETE FROM shares WHERE content_id IS NULL');

        await queryInterface.changeColumn("shares", "content_id", {
            type: Sequelize.INTEGER,
            allowNull: false,
            references: {
                model: "content",
                key: "content_id",
            },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
        });
    },
};
