// scripts/backfillReelsFromContent.js
require("dotenv").config();

const { Sequelize, Op } = require("sequelize");
const sequelize = require("../src/models/index");
const Content = require("../src/models/content/content");
const ContentTeaser = require("../src/models/content/contentTeaser");
// adjust path if your models index is in a different place

async function run() {
  console.log("Starting backfill of Content -> ContentTeaser...");

  const t = await sequelize.transaction();
  try {
    // 1) Fetch all content that has *some* teaser info
    //    and for which we don't already have any ContentTeaser rows
    const contents = await Content.findAll({
      where: {
        teaser: {
          [Op.ne]: null,
        },
      },
      transaction: t,
    });

    console.log(`Found ${contents.length} content rows with teaser data.`);

    let totalRows = 0;

    for (const content of contents) {
      const cId = content.content_id;
      const teaserField = content.teaser;

      if (!teaserField) continue;

      // 2) Check if this content already has any teaser rows
      const existingTeasers = await ContentTeaser.count({
        where: { content_id: cId },
        transaction: t,
      });

      if (existingTeasers > 0) {
        console.log(
          `Skipping content_id=${cId} because it already has ${existingTeasers} ContentTeaser rows.`
        );
        continue;
      }

      // 3) Normalize teaserField to an array
      let teasersArray = Array.isArray(teaserField)
        ? teaserField
        : [teaserField];

      // 4) Build rows for ContentTeaser
      const rowsToInsert = [];

      teasersArray.forEach((teaserJson, idx) => {
        if (!teaserJson || typeof teaserJson !== "object") return;

        const variants = teaserJson.variants || {};
        const urlFromVariants =
          variants["480p"] ||
          variants["auto"] ||
          variants["720p"] ||
          variants["1080p"];

        const url = urlFromVariants || teaserJson.url || null;
        const s3Key = teaserJson.source_key || teaserJson.key || null;

        if (!url) {
          console.log(
            `Skipping teaser at index ${idx} for content_id=${cId} because no URL could be derived.`
          );
          return;
        }

        rowsToInsert.push({
          content_id: cId,
          index_in_set: idx,
          url,
          s3_key: s3Key,
          is_active: true,
        });
      });

      if (rowsToInsert.length === 0) {
        console.log(`No valid teasers for content_id=${cId}, skipping.`);
        continue;
      }

      await ContentTeaser.bulkCreate(rowsToInsert, {
        transaction: t,
        ignoreDuplicates: true, // safe if you have unique constraint on (content_id,index_in_set)
      });

      totalRows += rowsToInsert.length;
      console.log(
        `Backfilled ${rowsToInsert.length} teaser(s) for content_id=${cId}.`
      );
    }

    await t.commit();
    console.log(`Backfill complete. Inserted ${totalRows} ContentTeaser rows.`);
    process.exit(0);
  } catch (err) {
    console.error("Error during backfill:", err);
    await t.rollback();
    process.exit(1);
  }
}

run();
