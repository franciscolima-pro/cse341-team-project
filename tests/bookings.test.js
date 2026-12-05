
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import {
    createBooking,
    getBookingById
} from '../src/models/bookings.js';

const makeBooking = (
    id,
    ticketClass = 'Standard',
    selectedDay = '2026-12-01'
) => ({
    id,
    scheduleId: 1,
    tripId: '1',
    ticketClass,
    selectedDay,
    passengers: [
        {
            firstName: 'Alice',
            lastName: 'Smith',
            email: `${id.toLowerCase()}@example.com`,
            phone: '0123456789'
        }
    ]
});

describe('Booking creation', () => {
    test('creates a booking and redirects to its confirmation page', async () => {
        const response = await request(app)
            .post('/trips/book')
            .type('form')
            .send({
                scheduleId: '1',
                tripId: 'alpine-panorama',
                ticketClass: 'standard',
                selectedDay: 'monday',
                passengers: {
                    0: {
                        firstName: 'Alice',
                        lastName: 'Smith',
                        email: 'alice@example.com',
                        phone: '0123456789'
                    }
                }
            });

        expect(response.status).toBe(302);
        expect(response.headers.location).toMatch(
            /^\/trips\/confirmation\/JR[A-Z0-9]+$/
        );

        const confirmationId = response.headers.location.split('/').pop();
        const savedBooking = await getBookingById(confirmationId);

        expect(savedBooking).toBeTruthy();
        expect(savedBooking.scheduleId).toBe(1);
        expect(savedBooking.tripId).toBe('alpine-panorama');
        expect(savedBooking.ticketClass).toBe('standard');
        expect(savedBooking.selectedDay).toBe('monday');
        expect(savedBooking.passengers).toHaveLength(1);
        expect(savedBooking.passengers[0].email).toBe('alice@example.com');
    });

    test('displays the saved booking confirmation', async () => {
        const booking = await createBooking({
            id: 'JRTEST123',
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [
                {
                    firstName: 'Alice',
                    lastName: 'Smith',
                    email: 'alice@example.com',
                    phone: '0123456789'
                }
            ]
        });

        const response = await request(app)
            .get(`/trips/confirmation/${booking.id}`);

        expect(response.status).toBe(200);
        expect(response.text).toContain('Alice');
        expect(response.text).toContain('JRTEST123');
    });
});

describe('Bookings API write operations', () => {
    test('creates a booking through the API and saves it to the database', async () => {
        const response = await request(app)
            .post('/api/bookings')
            .send(makeBooking('TEMP'));

        expect(response.status).toBe(201);
        expect(response.body.id).toMatch(/^JR[A-Z0-9]+$/);

        const savedBooking = await getBookingById(response.body.id);

        expect(savedBooking).toBeTruthy();
        expect(savedBooking.ticketClass).toBe('Standard');
        expect(savedBooking.passengers[0].email).toBe('temp@example.com');
    });

    test('updates a booking and saves the changes to the database', async () => {
        await createBooking(makeBooking('BOOKUPDATE'));

        const response = await request(app)
            .put('/api/bookings/BOOKUPDATE')
            .send({ ticketClass: 'Business' });

        expect(response.status).toBe(200);
        expect(response.body.ticketClass).toBe('Business');

        const savedBooking = await getBookingById('BOOKUPDATE');

        expect(savedBooking.ticketClass).toBe('Business');
    });

    test('returns 404 when updating a missing booking', async () => {
        const response = await request(app)
            .put('/api/bookings/UNKNOWN')
            .send({ ticketClass: 'Business' });

        expect(response.status).toBe(404);
    });

    test('deletes a booking and verifies it is removed from the database', async () => {
        await createBooking(makeBooking('BOOKDELETE'));

        const response = await request(app)
            .delete('/api/bookings/BOOKDELETE');

        expect(response.status).toBe(200);
        expect(response.body.id).toBe('BOOKDELETE');

        const deletedBooking = await getBookingById('BOOKDELETE');

        expect(deletedBooking).toBeNull();
    });

    test('returns 404 when deleting a missing booking', async () => {
        const response = await request(app)
            .delete('/api/bookings/UNKNOWN');

        expect(response.status).toBe(404);
    });
});

describe('Bookings API pagination and filtering', () => {
    test('returns bookings with default pagination values', async () => {
        await createBooking(makeBooking('BOOK001'));
        await createBooking(makeBooking('BOOK002'));

        const response = await request(app).get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);
        expect(response.body.query).toEqual({
            page: 1,
            limit: 10
        });
        expect(response.body.pagination).toEqual({
            total: 2,
            page: 1,
            limit: 10,
            totalPages: 1
        });
    });

    test('returns the requested page and limit', async () => {
        for (let i = 1; i <= 12; i++) {
            await createBooking(
                makeBooking(`BOOK${String(i).padStart(3, '0')}`)
            );
        }

        const response = await request(app)
            .get('/api/bookings?page=2&limit=10');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);
        expect(response.body.pagination.total).toBe(12);
        expect(response.body.pagination.totalPages).toBe(2);
        expect(response.body.pagination.page).toBe(2);
        expect(response.body.pagination.limit).toBe(10);
    });

    test('returns an empty array when no bookings exist', async () => {
        const response = await request(app).get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
        expect(response.body.pagination.total).toBe(0);
        expect(response.body.pagination.totalPages).toBe(0);
    });

    test('returns bookings newest first by default', async () => {
        const older = await createBooking(makeBooking('BOOK001'));
        await new Promise((resolve) => setTimeout(resolve, 20));
        const newer = await createBooking(makeBooking('BOOK002'));

        const response = await request(app).get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.data[0].id).toBe(newer.id);
        expect(response.body.data[1].id).toBe(older.id);
    });

    test('filters bookings by ticket class', async () => {
        await createBooking(makeBooking('BOOK001', 'Standard'));
        await createBooking(makeBooking('BOOK002', 'Business'));

        const response = await request(app)
            .get('/api/bookings?ticketClass=Business');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].ticketClass).toBe('Business');
        expect(response.body.query.ticketClass).toBe('Business');
        expect(response.body.pagination.total).toBe(1);
    });

    test('filters bookings by date range', async () => {
        await createBooking(makeBooking('BOOK001', 'Standard', '2026-12-01'));
        await createBooking(makeBooking('BOOK002', 'Standard', '2026-12-10'));
        await createBooking(makeBooking('BOOK003', 'Standard', '2026-12-20'));

        const response = await request(app)
            .get('/api/bookings?startDate=2026-12-05&endDate=2026-12-15');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].id).toBe('BOOK002');
        expect(response.body.query.startDate).toBe('2026-12-05');
        expect(response.body.query.endDate).toBe('2026-12-15');
        expect(response.body.pagination.total).toBe(1);
    });

    test('combines ticket class, date filters, and pagination', async () => {
        for (let i = 1; i <= 12; i++) {
            await createBooking(
                makeBooking(
                    `BOOK${String(i).padStart(3, '0')}`,
                    i % 2 === 0 ? 'Business' : 'Standard',
                    '2026-12-10'
                )
            );
        }

        const response = await request(app)
            .get('/api/bookings?ticketClass=Business&startDate=2026-12-01&endDate=2026-12-20&page=2&limit=5');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.pagination.total).toBe(6);
        expect(response.body.pagination.page).toBe(2);
        expect(response.body.pagination.totalPages).toBe(2);
    });

    test.each([
        'page=0',
        'page=abc',
        'limit=0',
        'limit=51',
        'limit=abc',
        'ticketClass=',
        'startDate=invalid',
        'endDate=2026-02-30',
        'startDate=2026-12-20&endDate=2026-12-01',
        'unknown=value',
        'q=alice',
        'sort=id',
        'order=asc'
    ])('rejects invalid or unsupported query parameters: %s', async (query) => {
        const response = await request(app)
            .get(`/api/bookings?${query}`);

        expect(response.status).toBe(400);
    });
});
