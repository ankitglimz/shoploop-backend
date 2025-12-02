const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const SearchLog = sequelize.define(
    "search_log",
    {
        search_id: {
            type: DataTypes.INTEGER,
            autoIncrement: true,
            primaryKey: true,
        },
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: "user",
                key: "user_id",
            },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
        },
        uuid: {
            type: DataTypes.UUID,
            allowNull: true,
            references: {
                model: "user",
                key: "uuid",
            },
            onUpdate: "CASCADE",
            onDelete: "SET NULL",
        },
        query_text: {
            type: DataTypes.TEXT,
            allowNull: false,
        },
        search_type: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: "all",
            comment: "Type: all, content, creator",
        },
        result_count: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
        clicked_result_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
            comment: "Content ID or Creator ID that was clicked",
        },
        clicked_result_type: {
            type: DataTypes.STRING(20),
            allowNull: true,
            comment: "Type of result clicked: content or creator",
        },
        search_date: {
            type: DataTypes.DATEONLY,
            allowNull: false,
            defaultValue: DataTypes.NOW,
        },
        created_at: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
        },
    },
    {
        tableName: "search_logs",
        timestamps: false,
        underscored: true,
        indexes: [
            {
                fields: ["user_id"],
            },
            {
                fields: ["query_text"],
            },
            {
                fields: ["search_date"],
            },
            {
                fields: ["result_count"],
            },
        ],
    }
);

module.exports = SearchLog;
