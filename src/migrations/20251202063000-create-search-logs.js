"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable("search_logs", {
            search_id: {
                type: Sequelize.INTEGER,
                autoIncrement: true,
                primaryKey: true,
            },
            user_id: {
                type: Sequelize.INTEGER,
                allowNull: true,
                references: {
                    model: "user",
                    key: "user_id",
                },
                onUpdate: "CASCADE",
                onDelete: "SET NULL",
            },
            uuid: {
                type: Sequelize.UUID,
                allowNull: true,
                references: {
                    model: "user",
                    key: "uuid",
                },
                onUpdate: "CASCADE",
                onDelete: "SET NULL",
            },
            query_text: {
                type: Sequelize.TEXT,
                allowNull: false,
            },
            search_type: {
                type: Sequelize.STRING(20),
                allowNull: false,
                defaultValue: "all",
            },
            result_count: {
                type: Sequelize.INTEGER,
                allowNull: false,
                defaultValue: 0,
            },
            clicked_result_id: {
                type: Sequelize.INTEGER,
                allowNull: true,
            },
            clicked_result_type: {
                type: Sequelize.STRING(20),
                allowNull: true,
            },
            search_date: {
                type: Sequelize.DATEONLY,
                allowNull: false,
                defaultValue: Sequelize.NOW,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.NOW,
            },
        });

        // Add indexes
        await queryInterface.addIndex("search_logs", ["user_id"]);
        await queryInterface.addIndex("search_logs", ["query_text"]);
        await queryInterface.addIndex("search_logs", ["search_date"]);
        await queryInterface.addIndex("search_logs", ["result_count"]);
    },

    async down(queryInterface, Sequelize) {
        await queryInterface.dropTable("search_logs");
    },
};
