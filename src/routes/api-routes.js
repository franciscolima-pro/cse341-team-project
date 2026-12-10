
import { Router } from 'express';
import {
    createTrip,
    deleteTrip,
    getAllTrips,
    getTripById,
    updateTrip
} from '../controllers/trips.js';
import {
    getAllBookingsController,
    createBookingController,
    updateBookingController,
    deleteBookingController
} from '../controllers/bookings.js';
import { getAllTrains as getAllTrainsController } from '../controllers/trains.js';
import { requireApiLogin, requireApiRole } from '../middleware/auth.js';
import schedulesRouter from './schedules.js';
import usersRouter from './users.js';

const router = Router();

// 1-Pagination: Document pagination options and metadata for the trips endpoint.
// 2-Filters: Document text search and exact region/season filter parameters.
/**
 * @swagger
 * components:
 *   schemas:
 *     Trip:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         region:
 *           type: string
 *         startStation:
 *           type: string
 *         endStation:
 *           type: string
 *         duration:
 *           type: string
 *         distance:
 *           type: number
 *         highlights:
 *           type: array
 *           items:
 *             type: string
 *         bestSeason:
 *           type: string
 *         operatingMonths:
 *           type: array
 *           items:
 *             type: integer
 *         imageUrl:
 *           type: string
 *     Passenger:
 *       type: object
 *       properties:
 *         firstName:
 *           type: string
 *         lastName:
 *           type: string
 *         email:
 *           type: string
 *         phone:
 *           type: string
 *     Booking:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         scheduleId:
 *           type: integer
 *         tripId:
 *           type: string 
 *         ticketClass:
 *           type: string
 *         selectedDay:
 *           type: string
 *         passengers:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Passenger'
 *         createdAt:
 *           type: string
 *           format: date-time
 *     Train:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         name:
 *           type: string
 *         operator:
 *           type: string
 *         imageUrl:
 *           type: string
 *         imageAlt:
 *           type: string
 *         type:
 *           type: string
 *         maxSpeedKmh:
 *           type: number
 *         capacity:
 *           type: number
 *         powerSource:
 *           type: string
 *         bestFor:
 *           type: string
 *         description:
 *           type: string
 *     TrainListResponse:
 *       type: object
 *       properties:
 *         data:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Train'
 *         query:
 *           type: object
 *           properties:
 *             page:
 *               type: integer
 *             limit:
 *               type: integer
 *             search:
 *               type: string
 *             type:
 *               type: string
 *             operator:
 *               type: string
 *             powerSource:
 *               type: string
 *             sort:
 *               type: string
 *               enum: [id, name, operator, type, maxSpeedKmh, capacity, powerSource]
 *             order:
 *               type: string
 *               enum: [asc, desc]
 *         pagination:
 *           type: object
 *           properties:
 *             page:
 *               type: integer
 *             limit:
 *               type: integer
 *             totalItems:
 *               type: integer
 *             totalPages:
 *               type: integer
 *             hasNextPage:
 *               type: boolean
 *             hasPreviousPage:
 *               type: boolean
 *     ApiError:
 *       type: object
 *       properties:
 *         error:
 *           type: string
 *
 * /api/trips:
 *   post:
 *     summary: Create a trip (admin only)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Trip'
 *     responses:
 *       201:
 *         description: Trip created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       400:
 *         description: Invalid trip data
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       409:
 *         description: A trip with this ID already exists
 *       500:
 *         description: Failed to create trip
 *   get:
 *     summary: Get a paginated list of trips
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *           minimum: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           minimum: 1
 *           maximum: 50
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [name, region, bestSeason, distance, createdAt]
 *           default: name
 *       - in: query
 *         name: order
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *       - in: query
 *         name: q
 *         description: Search trip names and descriptions.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *       - in: query
 *         name: region
 *         description: Filter by an available trip region.
 *         schema:
 *           type: string
 *       - in: query
 *         name: season
 *         description: Filter by an available best season.
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: A page of trips and pagination metadata
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 trips:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Trip'
 *                 query:
 *                   type: object
 *                   properties:
 *                     q:
 *                       type: string
 *                       nullable: true
 *                     region:
 *                       type: string
 *                       nullable: true
 *                     season:
 *                       type: string
 *                       nullable: true
 *                 filters:
 *                   type: object
 *                   properties:
 *                     regions:
 *                       type: array
 *                       items:
 *                         type: string
 *                     seasons:
 *                       type: array
 *                       items:
 *                         type: string
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     totalItems:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *                     hasNextPage:
 *                       type: boolean
 *                     hasPreviousPage:
 *                       type: boolean
 *       400:
 *         description: Invalid pagination, sort, order, search, or filter parameter
 *       500:
 *         description: Failed to fetch trips
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
// 1-Pagination: Connect GET /api/trips to the paginated trips controller.
// 2-Filters: Route search and exact-filter requests through the same list controller.
router.get('/trips', getAllTrips);
router.post('/trips', requireApiRole('admin'), createTrip);

/**
 * @swagger
 * /api/trips/{id}:
 *   put:
 *     summary: Update a trip (admin only)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Trip'
 *     responses:
 *       200:
 *         description: Trip updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       400:
 *         description: Invalid trip data
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Trip not found
 *       409:
 *         description: A trip with this ID already exists
 *       500:
 *         description: Failed to update trip
 *   delete:
 *     summary: Delete a trip (admin only)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Trip deleted
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Trip not found
 *       500:
 *         description: Failed to delete trip
 *   get:
 *     summary: Get a trip by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The requested trip
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       404:
 *         description: Trip not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       500:
 *         description: Failed to fetch trip
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/trips/:id', getTripById);
router.put('/trips/:id', requireApiRole('admin'), updateTrip);
router.delete('/trips/:id', requireApiRole('admin'), deleteTrip);


/**
 * @swagger
 * /api/bookings:
 *   get:
 *     summary: Get bookings with pagination and filtering
 *     description: Returns bookings sorted by booking date, newest first. Supports filtering by ticket class and travel date range while retaining pagination.
 *     tags:
 *       - Bookings
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number to retrieve.
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *         description: Number of bookings per page.
 *       - in: query
 *         name: ticketClass
 *         schema:
 *           type: string
 *         description: Filter bookings by ticket class.
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Include bookings with a travel date on or after this date.
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Include bookings with a travel date on or before this date.
 *     responses:
 *       200:
 *         description: Filtered and paginated list of bookings.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Booking'
 *                 query:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     ticketClass:
 *                       type: string
 *                       nullable: true
 *                     startDate:
 *                       type: string
 *                       nullable: true
 *                     endDate:
 *                       type: string
 *                       nullable: true
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     total:
 *                       type: integer
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *       400:
 *         description: Invalid filter, pagination value, or unsupported query parameter.
 *       500:
 *         description: Failed to fetch bookings.
 */


router.get('/bookings', getAllBookingsController);
router.post('/bookings', requireApiLogin, createBookingController);
router.put('/bookings/:id', requireApiLogin, updateBookingController);
router.patch('/bookings/:id', requireApiLogin, updateBookingController);
router.delete('/bookings/:id', requireApiLogin, deleteBookingController);

/**
 * @swagger
 * /api/trains:
 *   get:
 *     summary: Search, filter, sort, and paginate trains
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *       - in: query
 *         name: search
 *         required: false
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Case-insensitive search across train text fields.
 *       - in: query
 *         name: type
 *         required: false
 *         schema:
 *           type: string
 *         description: Exact match for the train type field.
 *       - in: query
 *         name: operator
 *         required: false
 *         schema:
 *           type: string
 *         description: Exact match for the train operator field.
 *       - in: query
 *         name: powerSource
 *         required: false
 *         schema:
 *           type: string
 *         description: Exact match for the train powerSource field.
 *       - in: query
 *         name: sort
 *         required: false
 *         schema:
 *           type: string
 *           enum: [id, name, operator, type, maxSpeedKmh, capacity, powerSource]
 *           default: name
 *       - in: query
 *         name: order
 *         required: false
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *     responses:
 *       200:
 *         description: A page of trains and pagination metadata
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrainListResponse'
 *       400:
 *         description: Invalid page or limit query parameter
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       500:
 *         description: Failed to fetch trains
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/trains', getAllTrainsController);

router.use('/users', usersRouter);

router.use('/trips', schedulesRouter);

export default router;
