const { DataTypes } = require("sequelize");
const sequelize = require("../index");

// models/contentTeaser.js
const ContentTeaser = sequelize.define(
  "ContentTeaser",
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
      autoIncrement: true,
    },
    content_id: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    index_in_set: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    url: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    s3_key: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    share_link: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: "content_teasers",
    underscored: true,
    timestamps: true,
  }
);

ContentTeaser.associate = (models) => {
  ContentTeaser.belongsTo(models.Content, {
    foreignKey: "content_id",
    as: "content",
  });
};
module.exports = ContentTeaser;
