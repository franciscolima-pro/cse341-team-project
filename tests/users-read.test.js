import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import { saveUser, signIn } from './users-api-helpers.js';

// 1 - Read tests: user list, individual profiles, access, and private data.
describe('1 - Read tests', () => {
    test('lets an administrator list users without authentication data', async () => {
        // Arrange: sign in as an admin and create another user.
        const { browser } = await signIn('admin');
        const customer = await saveUser({
            name: 'Customer Example',
            username: 'customer-example',
            email: 'customer@example.test'
        });

        // Act: request the collection and one user's details.
        const response = await browser.get('/api/users');
        const detailResponse = await browser.get(`/api/users/${customer._id}`);

        // Assert: the admin receives public fields from both endpoints.
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);
        expect(response.body.data[0]).toHaveProperty('role');
        expect(response.body.data[0]).not.toHaveProperty('passwordHash');
        expect(response.body.data[0]).not.toHaveProperty('password');
        expect(response.text).not.toContain('private-hash-');
        expect(detailResponse.status).toBe(200);
        expect(detailResponse.body.id).toBe(customer._id.toString());
        expect(detailResponse.body).not.toHaveProperty('passwordHash');
    });

    test('lets a standard user view only their own public details', async () => {
        // Arrange: create a signed-in customer and a different user.
        const { browser, user } = await signIn();
        const otherUser = await saveUser({
            name: 'Other Customer',
            username: 'other-customer',
            email: 'other@example.test'
        });

        // Act: request both the signed-in user's record and someone else's.
        const ownResponse = await browser.get(`/api/users/${user._id}`);
        const otherResponse = await browser.get(`/api/users/${otherUser._id}`);
        const listResponse = await browser.get('/api/users');

        // Assert: self-read works, but broader user access is forbidden.
        expect(ownResponse.status).toBe(200);
        expect(ownResponse.body.id).toBe(user._id.toString());
        expect(ownResponse.body).not.toHaveProperty('passwordHash');
        expect(otherResponse.status).toBe(403);
        expect(listResponse.status).toBe(403);
    });

    test('requires authentication to read users', async () => {
        // Act: request the collection without a signed-in session.
        const response = await request(app).get('/api/users');

        // Assert: the API returns an authentication error.
        expect(response.status).toBe(401);
    });
});
