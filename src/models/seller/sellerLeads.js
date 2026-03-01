const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const SellerLeads = sequelize.define(
  "seller_leads",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    full_name: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    brand_name: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    instagram_handle: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    email: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    phone_no: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    city_state: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    website: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    sell_as: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    sell_as_other: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    top_skus: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: [],
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "seller_leads",
    timestamps: true,
    underscored: true,
  }
);

module.exports = SellerLeads;
