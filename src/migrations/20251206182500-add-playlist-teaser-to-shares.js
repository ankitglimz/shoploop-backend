"use strict";

module.exports = {
    async up(queryInterface, Sequelize) {
        // 1. Add playlist_id column
        await queryInterface.addColumn("shares", "playlist_id", {
            type: Sequelize.INTEGER,
            allowNull: true,
            references: {
                model: "playlist",
                key: "playlist_id",
            },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
        });

        // 2. Add teaser_id column (for Reels)
        await queryInterface.addColumn("shares", "teaser_id", {
            type: Sequelize.BIGINT,
            allowNull: true,
            references: {
                model: "content_teasers",
                key: "id",
            },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
        });
    },

    async down(queryInterface, Sequelize) {
        await queryInterface.removeColumn("shares", "teaser_id");
        await queryInterface.removeColumn("shares", "playlist_id");
    },
};
