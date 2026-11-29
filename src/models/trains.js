//src/models/trains.js. 
import train from "./schemas/trains.js";

export const TRAIN_FILTER_FIELDS = ["type", "operator", "powerSource"];
export const TRAIN_SORT_FIELDS = [
  "id",
  "name",
  "operator",
  "type",
  "maxSpeedKmh",
  "capacity",
  "powerSource",
];

const SEARCH_FIELDS = [
  "id",
  "name",
  "operator",
  "type",
  "powerSource",
  "bestFor",
  "description",
  "imageAlt",
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getTrainById(id) {
  return train.findOne({ id }).lean();
}

export async function getAllTrains({
  page = 1,
  limit = 10,
  search = "",
  type = "",
  operator = "",
  powerSource = "",
  sort = "name",
  order = "asc",
} = {}) {
  const skip = (page - 1) * limit;
  const filter = {};
  const filterValues = { type, operator, powerSource };

  for (const field of TRAIN_FILTER_FIELDS) {
    if (filterValues[field]) {
      filter[field] = filterValues[field];
    }
  }

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), "i");
    filter.$or = SEARCH_FIELDS.map((field) => ({ [field]: searchRegex }));
  }

  const sortOrder = {
    [sort]: order === "desc" ? -1 : 1,
    _id: 1,
  };
  const query = train.find(filter);
  const [trains, totalItems] = await Promise.all([
    query.sort(sortOrder).skip(skip).limit(limit).lean(),
    train.countDocuments(filter),
  ]);
  return { trains, totalItems };
}