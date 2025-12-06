const { DataTypes } = require("sequelize");
const sequelize = require("../index");

// models/userTeaserImpression.js
module.exports = (sequelize, DataTypes) => {
  const UserTeaserImpression = sequelize.define(
    "UserTeaserImpression",
    {
      user_uuid: {
        type: DataTypes.UUID,
        primaryKey: true,
      },
      teaser_id: {
        type: DataTypes.BIGINT,
        primaryKey: true,
      },
      content_id: {
        type: DataTypes.BIGINT,
        allowNull: false,
      },
      impressions: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      last_shown: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      tableName: "user_teaser_impressions",
      underscored: true,
      timestamps: false,
    }
  );

  UserTeaserImpression.associate = (models) => {
    UserTeaserImpression.belongsTo(models.ContentTeaser, {
      foreignKey: "teaser_id",
      as: "teaser",
    });
  };

  return UserTeaserImpression;
};
