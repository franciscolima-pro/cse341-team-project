
import { getDb } from '../db/connect.js';
import { generateConfirmationCode } from '../includes/helpers.js';

import {
    createBooking,
    getBookingById,
    getAllBookings,
    updateBooking,
    deleteBooking
} from '../models/bookings.js';

const createBookingApi = async (req, res) => {
    try {
        const bookingData = {
            ...req.body,
            id: generateConfirmationCode()
        };

        const savedBooking = await createBooking(bookingData);

        return res.status(201).json(savedBooking);
    } catch (error) {
        return res.status(400).json({
            error: 'Unable to create booking',
            details: error.message
        });
    }
};

const updateBookingApi = async (req, res) => {
    try {
        const bookingData = { ...req.body };
        delete bookingData.id;

        const updatedBooking = await updateBooking(
            req.params.id,
            bookingData
        );

        if (!updatedBooking) {
            return res.status(404).json({ error: 'Booking not found' });
        }

        return res.status(200).json(updatedBooking);
    } catch (error) {
        return res.status(400).json({
            error: 'Unable to update booking',
            details: error.message
        });
    }
};

const deleteBookingApi = async (req, res) => {
    try {
        const deletedBooking = await deleteBooking(req.params.id);

        if (!deletedBooking) {
            return res.status(404).json({ error: 'Booking not found' });
        }

        return res.status(200).json({
            message: 'Booking deleted successfully',
            id: deletedBooking.id
        });
    } catch (error) {
        return res.status(500).json({
            error: 'Unable to delete booking'
        });
    }
};

const bookingPage = async (req, res) => {
    const { scheduleId } = req.params;
    const db = getDb();

    const schedule = await db.collection('schedules').findOne({
        id: Number(scheduleId)
    });

    if (!schedule) {
        return res.status(404).send('Schedule not found');
    }

    const trip = await db.collection('trips').findOne({
        id: schedule.tripId
    });

    if (!trip) {
        return res.status(404).send('Trip not found');
    }

    const ticketClasses = await db.collection('ticketClasses').find({}).toArray();

    const ticketOptions = ticketClasses.map((ticketClass) => ({
        class: ticketClass.class,
        name: ticketClass.name,
        price: trip.distance * ticketClass.pricePerKm,
        amenities: ticketClass.amenities,
        description: ticketClass.description
    }));

    return res.render('trips/book', {
        title: 'Book Trip',
        schedule,
        ticketOptions
    });
};

const processBookingRequest = async (req, res) => {
    const passengers = Object.values(req.body.passengers || {});

    const booking = {
        ...req.body,
        id: generateConfirmationCode(),
        passengers
    };

    await createBooking(booking);

    return res.redirect(`/trips/confirmation/${booking.id}`);
};

const createBookingController = async (req, res) => {
    try {
        const {
            scheduleId,
            tripId,
            ticketClass,
            selectedDay,
            passengers
        } = req.body;

        if (
            !scheduleId ||
            !tripId ||
            !ticketClass ||
            !selectedDay ||
            !Array.isArray(passengers) ||
            passengers.length === 0
        ) {
            return res.status(400).json({
                message: 'All booking fields are required.'
            });
        }

        const db = getDb();

        const schedule = await db.collection('schedules').findOne({
            id: Number(scheduleId)
        });

        if (!schedule || schedule.tripId !== tripId) {
            return res.status(400).json({
                message: 'Invalid schedule or trip.'
            });
        }

        if (!schedule.daysOfWeek.includes(selectedDay)) {
            return res.status(400).json({
                message: 'Invalid travel day.'
            });
        }

        const validTicketClass = await db.collection('ticketClasses').findOne({
            class: ticketClass
        });

        if (!validTicketClass) {
            return res.status(400).json({
                message: 'Invalid ticket class.'
            });
        }

        const savedBooking = await createBooking({
            id: generateConfirmationCode(),
            userId: req.user.id,
            scheduleId: Number(scheduleId),
            tripId,
            ticketClass,
            selectedDay,
            passengers
        });

        return res.status(201).json({
            booking: savedBooking
        });
    } catch (error) {
        console.error('Error creating booking:', error);

        return res.status(500).json({
            message: 'Error creating booking'
        });
    }
};

const updateBookingController = async (req, res) => {
    try {
        const { id } = req.params;
        const existingBooking = await getBookingById(id);

        if (!existingBooking) {
            return res.status(404).json({
                message: 'Booking not found'
            });
        }

        const isAdmin = req.user.role === 'admin';
        const isOwner = String(existingBooking.userId) === req.user.id;

        if (!isAdmin && !isOwner) {
            return res.status(403).json({
                message: 'You cannot update this booking'
            });
        }

        const allowedFields = ['ticketClass', 'selectedDay', 'passengers'];
        const updates = {};

        for (const field of Object.keys(req.body)) {
            if (!allowedFields.includes(field)) {
                return res.status(400).json({
                    message: `Cannot update field: ${field}`
                });
            }

            updates[field] = req.body[field];
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: 'No valid fields provided'
            });
        }

        if (updates.ticketClass) {
            const db = getDb();
            const validClass = await db.collection('ticketClasses').findOne({
                class: updates.ticketClass
            });

            if (!validClass) {
                return res.status(400).json({
                    message: 'Invalid ticket class'
                });
            }
        }

        const updatedBooking = await updateBooking(id, updates);

        return res.status(200).json({
            booking: updatedBooking
        });
    } catch (error) {
        console.error('Error updating booking:', error);

        return res.status(500).json({
            message: 'Error updating booking'
        });
    }
};

const deleteBookingController = async (req, res) => {
    try {
        const { id } = req.params;
        const existingBooking = await getBookingById(id);

        if (!existingBooking) {
            return res.status(404).json({
                message: 'Booking not found'
            });
        }

        const isAdmin = req.user.role === 'admin';
        const isOwner = String(existingBooking.userId) === req.user.id;

        if (!isAdmin && !isOwner) {
            return res.status(403).json({
                message: 'You cannot delete this booking'
            });
        }

        await deleteBooking(id);

        return res.status(200).json({
            message: 'Booking deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting booking:', error);

        return res.status(500).json({
            message: 'Error deleting booking'
        });
    }
};

const confirmationPage = async (req, res) => {
    const { confirmationId } = req.params;
    const confirmation = await getBookingById(confirmationId);

    if (!confirmation) {
        return res.status(404).send('Booking not found');
    }

    return res.render('trips/confirm', {
        title: 'Trip Confirmation',
        confirmation
    });
};

const allowedQueryParams = [
    'page',
    'limit',
    'ticketClass',
    'startDate',
    'endDate'
];

const parsePositiveInteger = (
    value,
    defaultValue,
    maximum = Number.MAX_SAFE_INTEGER
) => {
    if (value === undefined) return defaultValue;

    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
        return null;
    }

    const number = Number(value);

    if (!Number.isSafeInteger(number) || number > maximum) {
        return null;
    }

    return number;
};

const isValidDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
};

const getAllBookingsController = async (req, res) => {
    try {
        const invalidParam = Object.keys(req.query).find(
            (param) => !allowedQueryParams.includes(param)
        );

        if (invalidParam) {
            return res.status(400).json({
                error: `Invalid query parameter: ${invalidParam}`
            });
        }

        const { ticketClass, startDate, endDate } = req.query;

        const page = parsePositiveInteger(req.query.page, 1);
        const limit = parsePositiveInteger(req.query.limit, 10, 50);

        if (page === null || limit === null) {
            return res.status(400).json({
                error: 'Page must be positive and limit must be between 1 and 50.'
            });
        }

        if (
            ticketClass !== undefined &&
            (typeof ticketClass !== 'string' || !ticketClass.trim())
        ) {
            return res.status(400).json({
                error: 'Ticket class must be a non-empty string.'
            });
        }

        if (
            (startDate !== undefined && !isValidDate(startDate)) ||
            (endDate !== undefined && !isValidDate(endDate))
        ) {
            return res.status(400).json({
                error: 'Dates must be valid dates in YYYY-MM-DD format.'
            });
        }

        if (startDate && endDate && startDate > endDate) {
            return res.status(400).json({
                error: 'Start date cannot be after end date.'
            });
        }

        const filters = {
            ticketClass: ticketClass?.trim(),
            startDate,
            endDate
        };

        const { data, total } = await getAllBookings({
            page,
            limit,
            ...filters
        });

        return res.status(200).json({
            data,
            query: {
                page,
                limit,
                ...filters
            },
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Error retrieving bookings:', error);

        return res.status(500).json({
            message: 'Error retrieving bookings',
            error: error.message
        });
    }
};

const bookingsAdminPage = (req, res) => {
    return res.render('bookings', {
        title: 'Manage Bookings'
    });
};

export {
    bookingPage,
    processBookingRequest,
    confirmationPage,
    getAllBookingsController,
    createBookingController,
    updateBookingController,
    deleteBookingController,
    bookingsAdminPage
};