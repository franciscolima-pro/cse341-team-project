//src/controllers/trains.js
import {
  getTrainById as findTrainById,
  getAllTrains as findAllTrains,
  TRAIN_FILTER_FIELDS,
  TRAIN_SORT_FIELDS,
} from "../models/trains.js";

const ALLOWED_QUERY_PARAMETERS = new Set([
  "page",
  "limit",
  "search",
  ...TRAIN_FILTER_FIELDS,
  "sort",
  "order",
]);
const SEARCH_FIELDS_MAX_LENGTH = 100;

function parseIntegerParameter(value, name, defaultValue, maximum) {
  const rangeMessage =
    maximum === undefined
      ? `${name} must be an integer >= 1`
      : `${name} must be an integer from 1 to ${maximum}`;

  if (value === undefined) {
    return { value: defaultValue };
  }

  if (
    typeof value !== "string" ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < 1 ||
    (maximum !== undefined && Number(value) > maximum)
  ) {
    return { error: rangeMessage };
  }

  return { value: Number(value) };
}

function parseStringParameter(value, name, defaultValue = "") {
  if (value === undefined) {
    return { value: defaultValue };
  }

  if (typeof value !== "string") {
    return { error: `${name} must be a single string value` };
  }

  const normalizedValue = value.trim();
  if (name === "search" && normalizedValue.length > SEARCH_FIELDS_MAX_LENGTH) {
    return { error: `search must be ${SEARCH_FIELDS_MAX_LENGTH} characters or fewer` };
  }

  return { value: normalizedValue };
}

export async function getTrainById(req, res) {
  try {
    const { id } = req.params;

    const train = await findTrainById(id);

    if (!train) {
      return res.status(404).json({
        error: "Train not found",
      });
    }

    return res.status(200).json(train);
  } catch (error) {
    console.error("Error fetching train:", error);

    return res.status(500).json({
      error: "Failed to fetch train",
    });
  }
}

export async function getAllTrains(req, res) {
  const unknownParameter = Object.keys(req.query).find(
    (parameter) => !ALLOWED_QUERY_PARAMETERS.has(parameter),
  );
  if (unknownParameter) {
    return res.status(400).json({
      error: `Unknown query parameter: ${unknownParameter}`,
    });
  }

  const pageResult = parseIntegerParameter(req.query.page, "page", 1);
  const limitResult = parseIntegerParameter(req.query.limit, "limit", 10, 50);
  if (pageResult.error || limitResult.error) {
    return res.status(400).json({
      error: pageResult.error || limitResult.error,
    });
  }

  const searchResult = parseStringParameter(req.query.search, "search");
  const sortResult = parseStringParameter(req.query.sort, "sort", "name");
  const orderResult = parseStringParameter(req.query.order, "order", "asc");
  const filterResults = Object.fromEntries(
    TRAIN_FILTER_FIELDS.map((field) => [
      field,
      parseStringParameter(req.query[field], field),
    ]),
  );
  const invalidFilter = TRAIN_FILTER_FIELDS.find(
    (field) => filterResults[field].error,
  );

  if (searchResult.error || sortResult.error || orderResult.error || invalidFilter) {
    return res.status(400).json({
      error:
        searchResult.error ||
        filterResults[invalidFilter]?.error ||
        sortResult.error ||
        orderResult.error,
    });
  }

  const search = searchResult.value;
  const sort = sortResult.value;
  const order = orderResult.value;
  const filters = Object.fromEntries(
    TRAIN_FILTER_FIELDS
      .filter((field) => filterResults[field].value)
      .map((field) => [field, filterResults[field].value]),
  );

  if (!TRAIN_SORT_FIELDS.includes(sort)) {
    return res.status(400).json({
      error: `sort must be one of: ${TRAIN_SORT_FIELDS.join(", ")}`,
    });
  }

  if (!["asc", "desc"].includes(order)) {
    return res.status(400).json({
      error: "order must be either asc or desc",
    });
  }

  try {
    const page = pageResult.value;
    const limit = limitResult.value;
    const { trains, totalItems } = await findAllTrains({
      page,
      limit,
      search,
      ...filters,
      sort,
      order,
    });
    const totalPages =
      totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

    return res.status(200).json({
      data: trains,
      query: {
        page,
        limit,
        ...(search ? { search } : {}),
        ...filters,
        sort,
        order,
      },
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: totalPages > 0 && page > 1,
      },
    });
  } catch (error) {
    console.error("Error fetching trains:", error);

    return res.status(500).json({
      error: "Failed to fetch trains",
    });
  }
}