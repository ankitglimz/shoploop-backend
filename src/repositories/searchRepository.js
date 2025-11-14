// repositories/searchRepository.js
const esClient = require("../config/elasticsearch");

const CONTENT_INDEX = "contents";
const CREATOR_INDEX = "creators";

async function getUnifiedSearchResults(
  query,
  type = "all",
  page = 1,
  limit = 10
) {
  const from = (page - 1) * limit;

  const indices =
    type === "content"
      ? [CONTENT_INDEX]
      : type === "creator"
      ? [CREATOR_INDEX]
      : [CONTENT_INDEX, CREATOR_INDEX];

  const body = {
    from,
    size: limit,
    query: {
      bool: {
        should: [
          {
            multi_match: {
              query,
              fields: [
                "title", // content title
                "description", // content description
                "first_name", // creator first_name
                "last_name", // creator last_name
                "username", // creator username
              ],
              fuzziness: "AUTO",
            },
          },
        ],
        minimum_should_match: 1,
      },
    },
    highlight: {
      fields: {
        title: {},
        description: {},
        name: {},
        username: {},
      },
    },
  };

  try {
    const response = await esClient.search({
      index: indices,
      body,
    });

    const total = response.hits.total?.value || 0;
    const hits = response.hits.hits;

    const results = hits.map((hit) => {
      const idx = hit._index;
      const src = hit._source;
      const highlight = hit.highlight || {};

      if (idx === CONTENT_INDEX) {
        return {
          type: "content",
          id: src.id,
          title: src.title,
          description: src.description,
          creator_id: src.creator_id,
          thumbnail: src.thumbnail,
          video: src.video,
          teaser: src.teaser,
          created_at: src.created_at,
          score: hit._score,
          highlight,
        };
      } else {
        // creator
        return {
          type: "creator",
          id: src.id,
          first_name: src.first_name,
          last_name: src.last_name,
          username: src.username,
          profile_image: src.profile_image,
          score: hit._score,
          highlight,
        };
      }
    });

    return {
      ok: true,
      data: {
        query,
        type,
        page,
        limit,
        total,
        results,
      },
    };
  } catch (error) {
    console.error("searchRepository.getUnifiedSearchResults error:", error);
    return {
      ok: false,
      message: "Elasticsearch search failed",
      error: error.message,
    };
  }
}

module.exports = {
  getUnifiedSearchResults,
};
