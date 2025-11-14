// sync/esSyncJob.js

const fs = require("fs");
const path = require("path");
const sequelize = require("../models/index");
// const seq = require("../config/supabase"); // your Sequelize instance/module
const Creators = require("../models/creator/creators"); // your creator model
const Content = require("../models/content/content"); // your content model
const esClient = require("../config/elasticsearch"); // your ES client
const { Op } = require("sequelize");

// file to persist last sync times
const STATE_FILE = path.join(__dirname, "lastSyncState.json");

// load state or initialise
let state = { creators: null, contents: null };
try {
  const raw = fs.readFileSync(STATE_FILE, "utf8");
  state = JSON.parse(raw);
} catch (err) {
  // file might not exist — that's okay
}

// Save state helper
function saveState() {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function syncCreators() {
  const lastAt = state.creators || new Date(0).toISOString();
  console.log(`Syncing creators updated after ${lastAt}`);
  const rows = await Creators.findAll({
    where: {
      updated_at: { [Op.gt]: lastAt },
    },
  });
  if (rows.length === 0) {
    console.log("No creator rows to sync");
    return;
  }
  const bulkOps = [];
  for (const r of rows) {
    bulkOps.push({ index: { _index: "creators", _id: r.creator_id } });
    bulkOps.push({
      id: r.creator_id,
      first_name: r.first_name,
      last_name: r.last_name,
      username: r.username,
      profile_image: r.profile_image,
      // uuid: r.uuid,
      // created_at: r.created_at,
      // updated_at: r.updated_at,
      // add other fields you care about
    });
  }
  const resp = await esClient.bulk({ body: bulkOps });
  if (resp.errors) {
    console.error("Errors indexing creators", resp.items);
  } else {
    state.creators = new Date().toISOString();
    saveState();
    console.log(`Indexed ${rows.length} creators`);
  }
}

async function syncContents() {
  const lastAt = state.contents || new Date(0).toISOString();
  console.log(`Syncing contents updated after ${lastAt}`);
  const rows = await Content.findAll({
    where: {
      updated_at: { [Op.gt]: lastAt },
    },
  });
  if (rows.length === 0) {
    console.log("No content rows to sync");
    return;
  }
  const bulkOps = [];
  for (const r of rows) {
    bulkOps.push({ index: { _index: "contents", _id: r.content_id } });
    bulkOps.push({
      content_id: r.content_id,
      creator_id: r.creator_id,
      title: r.title,
      description: r.description,
      thumbnail: r.thumbnail,
      video: r.video,
      teaser: r.teaser,
      // created_at: r.created_at,
      // updated_at: r.updated_at,
      // include other relevant fields
    });
  }
  const resp = await esClient.bulk({ body: bulkOps });
  if (resp.errors) {
    console.error("Errors indexing contents", resp.items);
  } else {
    state.contents = new Date().toISOString();
    saveState();
    console.log(`Indexed ${rows.length} contents`);
  }
}

async function runSyncJob() {
  try {
    await syncCreators();
    await syncContents();
    console.log("Sync job completed");
  } catch (err) {
    console.error("Sync job failed:", err);
  }
}

// If run as script
if (require.main === module) {
  runSyncJob().then(() => process.exit(0));
}

module.exports = runSyncJob;
