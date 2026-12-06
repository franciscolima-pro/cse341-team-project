import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import { saveUser, signIn } from './users-api-helpers.js';

// 2 - Write tests: registration coverage is in auth.test.js.
describe('2 - Write tests', () => {
    test('allows an administrator to update a user and saves the change', async () => {
        // Arrange: create an admin and a target record.
        const { browser } = await signIn('admin');
        const user = await saveUser({
            name: 'Before Update',
            username: 'before-update',
            email: 'before-update@example.test'
        });

        // Act: update the user's display name.
        const response = await browser
            .patch(`/api/users/${user._id}`)
            .send({ name: 'After Update' });
        const privateFieldResponse = await browser
            .patch(`/api/users/${user._id}`)
            .send({ passwordHash: 'should-not-be-editable' });

        // Assert: the update is saved and private fields cannot be edited.
        const savedUser = await User.findById(user._id);
        expect(response.status).toBe(200);
        expect(response.body.name).toBe('After Update');
        expect(privateFieldResponse.status).toBe(400);
        expect(savedUser.name).toBe('After Update');
        expect(savedUser.passwordHash).toBe(`private-hash-${user.username}`);
    });

    test('blocks unauthenticated and standard users from changing records', async () => {
        // Arrange: create a standard user and a separate target record.
        const { browser } = await signIn();
        const target = await saveUser({
            name: 'Protected User',
            username: 'protected-user',
            email: 'protected@example.test'
        });

        // Act: try to update and delete without admin privileges.
        const anonymousUpdate = await request(app)
            .patch(`/api/users/${target._id}`)
            .send({ name: 'Changed' });
        const standardUpdate = await browser
            .patch(`/api/users/${target._id}`)
            .send({ name: 'Changed' });
        const standardDelete = await browser.delete(`/api/users/${target._id}`);

        // Assert: requests are rejected and the stored record is unchanged.
        const savedUser = await User.findById(target._id);
        expect(anonymousUpdate.status).toBe(401);
        expect(standardUpdate.status).toBe(403);
        expect(standardDelete.status).toBe(403);
        expect(savedUser.name).toBe('Protected User');
    });

    test('allows an administrator to delete a user from the database', async () => {
        // Arrange: create an admin and a user to remove.
        const { browser } = await signIn('admin');
        const user = await saveUser({
            name: 'Delete Me',
            username: 'delete-me',
            email: 'delete-me@example.test'
        });

        // Act: delete the user through the API.
        const response = await browser.delete(`/api/users/${user._id}`);

        // Assert: deletion succeeds and the record is gone.
        expect(response.status).toBe(204);
        expect(await User.findById(user._id)).toBeNull();
    });
});
