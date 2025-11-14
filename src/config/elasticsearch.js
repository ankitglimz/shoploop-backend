// config/elasticsearch.js
const { Client } = require("@elastic/elasticsearch");

const esClient = new Client({
  node: process.env.ELASTICSEARCH_URL || "http://localhost:9200",
  //   headers: {
  //     Accept: "application/vnd.elasticsearch+json;compatible-with=8",
  //     "Content-Type": "application/vnd.elasticsearch+json;compatible-with=8",
  //   },
  apiVersioning: true,
});

module.exports = esClient;
