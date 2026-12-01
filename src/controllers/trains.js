//src/controllers/trains.js
import {
  getTrainById as findTrainById,
  getAllTrains as findAllTrains,
} from "../models/trains.js";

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
  const rawPage = req.query.page;
  const rawLimit = req.query.limit;
  const page = rawPage === undefined ? 1 : Number(rawPage);
  const limit = rawLimit === undefined ? 10 : Number(rawLimit);

  if (
    (rawPage !== undefined &&
      (typeof rawPage !== "string" ||
        !Number.isInteger(page) ||
        page < 1)) ||
    (rawLimit !== undefined &&
      (typeof rawLimit !== "string" ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50))
  ) {
    return res.status(400).json({
      error: "page must be an integer >= 1 and limit must be an integer from 1 to 50",
    });
  }

  try {
    const { trains, totalItems } = await findAllTrains({ page, limit });
    const totalPages =
      totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

    return res.status(200).json({
      data: trains,
      query: { page, limit },
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Error fetching trains:", error);

    return res.status(500).json({
      error: "Failed to fetch trains",
    });
  }
}