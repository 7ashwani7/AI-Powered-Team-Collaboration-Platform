const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 25;

/**
 * Parses and clamps query pagination parameters for ~500-team scale list endpoints.
 */
export function parsePagination(query = {}, { defaultSortBy = 'createdAt', allowedSortFields = [] } = {}) {
  const parsedPage = Number.parseInt(query.page, 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const parsedLimit = Number.parseInt(query.limit, 10);
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, MAX_LIMIT) : DEFAULT_LIMIT;

  const skip = (page - 1) * limit;

  const requestedSortBy = typeof query.sortBy === 'string' ? query.sortBy.trim() : '';
  const sortBy =
    allowedSortFields.length > 0 && allowedSortFields.includes(requestedSortBy)
      ? requestedSortBy
      : defaultSortBy;

  const sortOrder = query.sortOrder === 'asc' ? 1 : -1;
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 120) : '';

  return {
    page,
    limit,
    skip,
    sortBy,
    sortOrder,
    sort: { [sortBy]: sortOrder },
    search,
  };
}

/**
 * Builds consistent pagination metadata from total document count.
 */
export function buildPaginationMeta({ page, limit, total }) {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}
