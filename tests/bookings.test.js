
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { createBooking, getBookingById } from '../src/models/bookings.js';
import User from '../src/models/schemas/users.js';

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

const apiBooking = {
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
};

const registerAndLogin = async () => {
    const account = {
        name: 'Booking Test User',
        username: 'bookingtest',
        email: 'bookingtest@example.com',
        password: 'a-test-password'
    };

    await request(app).post('/register').type('form').send(account);

    const browser = request.agent(app);

    await browser
        .post('/login')
        .type('form')
        .send({
            email: account.email,
            password: account.password
        });

    const user = await User.findOne({ email: account.email });

    return { browser, user };
};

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

    test('returns empty results when no bookings match the filters', async () => {
    await createBooking(makeBooking('BOOK001', 'Standard'));
    await createBooking(makeBooking('BOOK002', 'Business'));

    const response = await request(app)
        .get('/api/bookings?ticketClass=Premium');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.query.ticketClass).toBe('Premium');
    expect(response.body.pagination.total).toBe(0);
    expect(response.body.pagination.totalPages).toBe(0);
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

describe('Bookings API write operations', () => {
    test('creates a booking for the logged-in user', async () => {
        const { browser, user } = await registerAndLogin();

        const response = await browser
            .post('/api/bookings')
            .send(apiBooking);

        expect(response.status).toBe(201);
        expect(response.body.booking).toBeDefined();
        expect(response.body.booking.tripId).toBe('alpine-panorama');
        expect(response.body.booking.ticketClass).toBe('standard');
        expect(String(response.body.booking.userId)).toBe(user._id.toString());

        const savedBooking = await getBookingById(response.body.booking.id);

        expect(savedBooking).not.toBeNull();
        expect(savedBooking.passengers).toHaveLength(1);
        expect(savedBooking.passengers[0].firstName).toBe('Alice');
    });

    test('rejects booking creation when the user is not logged in', async () => {
    const response = await request(app)
        .post('/api/bookings')
        .send(apiBooking);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Authentication required');
});
test('allows the booking owner to update their booking', async () => {
    const { browser } = await registerAndLogin();

    const createResponse = await browser
        .post('/api/bookings')
        .send(apiBooking);

    const bookingId = createResponse.body.booking.id;

    const updateResponse = await browser
        .patch(`/api/bookings/${bookingId}`)
        .send({ ticketClass: 'premium' });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.booking.ticketClass).toBe('premium');

    const updatedBooking = await getBookingById(bookingId);
    expect(updatedBooking.ticketClass).toBe('premium');
});
test('prevents another customer from updating the booking', async () => {
    const { browser: ownerBrowser } = await registerAndLogin();

    const createResponse = await ownerBrowser
        .post('/api/bookings')
        .send(apiBooking);

    const bookingId = createResponse.body.booking.id;

    const otherAccount = {
        name: 'Another User',
        username: 'anotheruser',
        email: 'another@example.com',
        password: 'a-test-password'
    };

    await request(app).post('/register').type('form').send(otherAccount);

    const otherBrowser = request.agent(app);

    await otherBrowser
        .post('/login')
        .type('form')
        .send({
            email: otherAccount.email,
            password: otherAccount.password
        });

    const response = await otherBrowser
        .patch(`/api/bookings/${bookingId}`)
        .send({ ticketClass: 'premium' });

    expect(response.status).toBe(403);

    const unchangedBooking = await getBookingById(bookingId);
    expect(unchangedBooking.ticketClass).toBe('standard');
});

test('allows the booking owner to delete their booking', async () => {
    const { browser } = await registerAndLogin();

    const createResponse = await browser
        .post('/api/bookings')
        .send(apiBooking);

    const bookingId = createResponse.body.booking.id;

    const deleteResponse = await browser
        .delete(`/api/bookings/${bookingId}`);

    expect(deleteResponse.status).toBe(200);
    expect(deleteResponse.body.message).toBe('Booking deleted successfully');

    const deletedBooking = await getBookingById(bookingId);
    expect(deletedBooking).toBeNull();
});
test('prevents another customer from deleting the booking', async () => {
    const { browser: ownerBrowser } = await registerAndLogin();

    const createResponse = await ownerBrowser
        .post('/api/bookings')
        .send(apiBooking);

    const bookingId = createResponse.body.booking.id;

    const otherAccount = {
        name: 'Another User',
        username: 'anotheruser',
        email: 'another@example.com',
        password: 'a-test-password'
    };

    await request(app).post('/register').type('form').send(otherAccount);

    const otherBrowser = request.agent(app);

    await otherBrowser
        .post('/login')
        .type('form')
        .send({
            email: otherAccount.email,
            password: otherAccount.password
        });

    const response = await otherBrowser
        .delete(`/api/bookings/${bookingId}`);

    expect(response.status).toBe(403);

    const existingBooking = await getBookingById(bookingId);
    expect(existingBooking).not.toBeNull();
});

});