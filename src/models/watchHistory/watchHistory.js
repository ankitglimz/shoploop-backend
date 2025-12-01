"use strict";
const { Model } = require("sequelize");
const { v4: uuidv4 } = require("uuid");

module.exports = (sequelize, DataTypes) => {
  class WatchHistory extends Model {
    static associate(models) {
      // Define associations here
      WatchHistory.belongsTo(models.Users, {
        foreignKey: "user_id",
        as: "user",
      });

      WatchHistory.belongsTo(models.Content, {
        foreignKey: "content_id",
        as: "content",
      });
    }
  }

  WatchHistory.init(
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      history_id: {
        type: DataTypes.UUID,
        defaultValue: () => uuidv4(),
        unique: true,
      },
      user_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: "users",
          key: "user_id",
        },
      },
      creator_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: "creator",
          key: "creator_id",
        },
      },
      content_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: "content",
          key: "content_id",
        },
      },
      duration_watched: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
        comment: "Duration watched in seconds",
      },
      total_duration: {
        type: DataTypes.FLOAT,
        allowNull: false,
        comment: "Total duration of content in seconds",
      },
      total_duration_watched: {
        type: DataTypes.FLOAT,
        allowNull: false,
        comment: "Total duration of content watched in seconds",
      },
      percentage_watched: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
        comment: "Percentage of content watched (0-100)",
      },
      is_completed: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        comment: "True if watched more than 90%",
      },
      last_watched_at: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      sequelize,
      modelName: "WatchHistory",
      tableName: "watch_history",
      timestamps: true,
      underscored: true,
      hooks: {
        beforeSave: (watchHistory) => {
          // Calculate percentage watched before saving
          if (watchHistory.duration_watched && watchHistory.total_duration) {
            watchHistory.percentage_watched = Math.min(
              100,
              (watchHistory.duration_watched / watchHistory.total_duration) *
                100
            );

            // Mark as completed if watched more than 90%
            watchHistory.is_completed = watchHistory.percentage_watched >= 90;
          }
        },
      },
      indexes: [
        {
          unique: true,
          fields: ["user_id", "content_id"],
        },
        {
          fields: ["user_id"],
        },
        {
          fields: ["content_id"],
        },
        {
          fields: ["last_watched_at"],
        },
      ],
    }
  );

  return WatchHistory;
};
