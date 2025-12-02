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

async function getSearchAnalytics(days = 7) {
  const { Sequelize, QueryTypes } = require("sequelize");
  const sequelize = require("../models/index");

  try {
    const dateThreshold = new Date();
    dateThreshold.setDate(dateThreshold.getDate() - days);

    // Top 10 searches
    const topSearchesQuery = `
      SELECT 
        query_text,
        COUNT(*) as search_count,
        AVG(result_count) as avg_results,
        SUM(CASE WHEN result_count = 0 THEN 1 ELSE 0 END) as zero_results_count
      FROM search_logs
      WHERE created_at >= :dateThreshold
      GROUP BY query_text
      ORDER BY search_count DESC
      LIMIT 10
    `;

    // Searches with zero results
    const zeroResultsQuery = `
      SELECT 
        query_text,
        COUNT(*) as search_count,
        MAX(created_at) as last_searched
      FROM search_logs
      WHERE created_at >= :dateThreshold
        AND result_count = 0
      GROUP BY query_text
      ORDER BY search_count DESC
      LIMIT 10
    `;

    // Daily search trends
    const dailyTrendsQuery = `
      SELECT 
        search_date,
        COUNT(*) as total_searches,
        COUNT(DISTINCT user_id) as unique_users,
        AVG(result_count) as avg_results
      FROM search_logs
      WHERE created_at >= :dateThreshold
      GROUP BY search_date
      ORDER BY search_date DESC
    `;

    // Search type distribution
    const searchTypeQuery = `
      SELECT 
        search_type,
        COUNT(*) as count,
        ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
      FROM search_logs
      WHERE created_at >= :dateThreshold
      GROUP BY search_type
      ORDER BY count DESC
    `;

    // Click-through rate
    const ctrQuery = `
      SELECT 
        COUNT(*) as total_searches,
        SUM(CASE WHEN clicked_result_id IS NOT NULL THEN 1 ELSE 0 END) as clicked_searches,
        ROUND(
          SUM(CASE WHEN clicked_result_id IS NOT NULL THEN 1 ELSE 0 END) * 100.0 / COUNT(*),
          2
        ) as click_through_rate
      FROM search_logs
      WHERE created_at >= :dateThreshold
    `;

    const [topSearches, zeroResults, dailyTrends, searchTypes, ctr] =
      await Promise.all([
        sequelize.query(topSearchesQuery, {
          replacements: { dateThreshold },
          type: QueryTypes.SELECT,
        }),
        sequelize.query(zeroResultsQuery, {
          replacements: { dateThreshold },
          type: QueryTypes.SELECT,
        }),
        sequelize.query(dailyTrendsQuery, {
          replacements: { dateThreshold },
          type: QueryTypes.SELECT,
        }),
        sequelize.query(searchTypeQuery, {
          replacements: { dateThreshold },
          type: QueryTypes.SELECT,
        }),
        sequelize.query(ctrQuery, {
          replacements: { dateThreshold },
          type: QueryTypes.SELECT,
        }),
      ]);

    return {
      ok: true,
      data: {
        period_days: days,
        top_searches: topSearches,
        zero_result_searches: zeroResults,
        daily_trends: dailyTrends,
        search_type_distribution: searchTypes,
        click_through_rate: ctr[0] || {},
      },
    };
  } catch (error) {
    console.error("searchRepository.getSearchAnalytics error:", error);
    return {
      ok: false,
      message: "Failed to fetch search analytics",
      error: error.message,
    };
  }
}

module.exports = {
  getUnifiedSearchResults,
  getSearchAnalytics,
};
