import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import Role from '../src/models/schemas/roles.js';
import User from '../src/models/schemas/users.js';

const account = {
    name: 'Trip API Tester',
    username: 'trip-api-tester',
    email: 'trip-api-tester@example.com',
    password: 'a-test-password'
};

const tripFixture = {
    id: 'test-trip',
    name: 'Test Scenic Railway',
    description: 'A test journey through the mountains.',
    region: 'central',
    startStation: 'nagoya',
    endStation: 'toyama',
    duration: '3 hours',
    distance: 120,
    highlights: ['Mountain views'],
    bestSeason: 'autumn',
    operatingMonths: [4, 5, 6],
    imageUrl: '/images/routes/test-trip.png'
};

const loginAs = async (roleName) => {
    const browser = request.agent(app);
    await browser.post('/register').type('form').send(account);

    if (roleName === 'admin') {
        const adminRole = await Role.findOne({ name: 'admin' });
        await User.updateOne(
            { email: account.email },
            { $set: { role: adminRole._id } }
        );
    }

    await browser.post('/login')
        .type('form')
        .send({ email: account.email, password: account.password });

    return browser;
};

describe('Trip write API', () => {
    test.each([
        ['POST', '/api/trips', tripFixture],
        ['PUT', '/api/trips/alpine-panorama', { name: 'Updated trip name' }],
        ['DELETE', '/api/trips/alpine-panorama', undefined]
    ])('%s %s requires login and the admin role', async (method, path, body) => {
        const anonymousResponse = await request(app)[method.toLowerCase()](path)
            .send(body);
        expect(anonymousResponse.status).toBe(401);
        expect(anonymousResponse.body).toEqual({
            message: 'Authentication required'
        });

        const customer = await loginAs('customer');
        const customerResponse = await customer[method.toLowerCase()](path)
            .send(body);
        expect(customerResponse.status).toBe(403);
        expect(customerResponse.body).toEqual({ message: 'Forbidden' });
    });

    test('creates a trip and persists it in the test database', async () => {
        const admin = await loginAs('admin');
        const response = await admin.post('/api/trips').send(tripFixture);

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject(tripFixture);
        expect(response.body).toHaveProperty('_id');

        const savedTrip = await getDb().collection('trips')
            .findOne({ id: tripFixture.id });
        expect(savedTrip).toMatchObject(tripFixture);
    });

    test('rejects invalid and unsupported trip data without inserting it', async () => {
        const admin = await loginAs('admin');
        const invalidResponse = await admin.post('/api/trips')
            .send({ ...tripFixture, id: 'invalid-trip', distance: -1 });
        const unsupportedResponse = await admin.post('/api/trips')
            .send({ ...tripFixture, id: 'unsupported-trip', internalFlag: true });

        expect(invalidResponse.status).toBe(400);
        expect(invalidResponse.body.error).toContain('distance');
        expect(unsupportedResponse.status).toBe(400);
        expect(unsupportedResponse.body).toEqual({
            error: 'Request contains unsupported trip fields'
        });
        expect(await getDb().collection('trips').findOne({ id: 'invalid-trip' }))
            .toBeNull();
        expect(await getDb().collection('trips').findOne({ id: 'unsupported-trip' }))
            .toBeNull();
    });

    test('returns a conflict when creating a duplicate trip ID', async () => {
        const admin = await loginAs('admin');
        await admin.post('/api/trips').send(tripFixture);

        const response = await admin.post('/api/trips').send(tripFixture);

        expect(response.status).toBe(409);
        expect(response.body.error).toContain('duplicate key');
    });

    test('updates a trip and persists the changed fields', async () => {
        const admin = await loginAs('admin');
        const response = await admin.put('/api/trips/alpine-panorama')
            .send({ name: 'Updated Alpine Panorama', distance: 181 });

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'alpine-panorama',
            name: 'Updated Alpine Panorama',
            distance: 181
        });

        const savedTrip = await getDb().collection('trips')
            .findOne({ id: 'alpine-panorama' });
        expect(savedTrip).toMatchObject({
            name: 'Updated Alpine Panorama',
            distance: 181
        });
    });

    test('returns not found for a missing trip and rejects invalid updates', async () => {
        const admin = await loginAs('admin');
        const missingResponse = await admin.put('/api/trips/not-a-trip')
            .send({ name: 'No trip' });
        const invalidResponse = await admin.put('/api/trips/alpine-panorama')
            .send({ distance: -1 });

        expect(missingResponse.status).toBe(404);
        expect(missingResponse.body).toEqual({ error: 'Trip not found' });
        expect(invalidResponse.status).toBe(400);
        expect(invalidResponse.body.error).toContain('distance');

        const savedTrip = await getDb().collection('trips')
            .findOne({ id: 'alpine-panorama' });
        expect(savedTrip.distance).toBe(180);
    });

    test('deletes a trip and removes it from the test database', async () => {
        const admin = await loginAs('admin');
        const response = await admin.delete('/api/trips/alpine-panorama');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'alpine-panorama',
            name: 'Alpine Panorama Express'
        });
        expect(await getDb().collection('trips')
            .findOne({ id: 'alpine-panorama' })).toBeNull();
    });

    test('returns not found when deleting a trip that does not exist', async () => {
        const admin = await loginAs('admin');
        const response = await admin.delete('/api/trips/not-a-trip');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: 'Trip not found' });
    });
});
