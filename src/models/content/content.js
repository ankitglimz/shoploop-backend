const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const Content = sequelize.define(
  "content",
  {
    content_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true, // Auto-incrementing content ID
    },
    creator_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "creator",
        key: "creator_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "user",
        key: "user_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "user",
        key: "uuid",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    title: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    thumbnail: {
      type: DataTypes.JSONB, // Storing the URL or file path for the cover image
      allowNull: true, // This can be nullable if not all content requires a cover image
      defaultValue: {},
    },
    teaser: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: {},
    },
    video: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: {},
    },
    age_restriction: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    is_playlist: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    genre: {
      type: DataTypes.JSONB,
    },
    tags: {
      type: DataTypes.JSONB,
    },
    is_paid: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    playlist_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: "playlist",
        key: "playlist_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    status: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: "pending",
    },
    views_count: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    likes_count: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    share_count: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    comment_count: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    is_deleted: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    product_id: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "content",
    timestamps: true,
    underscored: true,
    hooks: {
      afterCreate: async (instance, options) => {
        if (!instance.product_id) {
          const pid = `content_${instance.content_id}`;
          await instance.update({ product_id: pid }, { transaction: options.transaction });
        }
      },
    },
  }
);

module.exports = Content;
