import { describe, expect, test } from 'vitest';
import { signIn, saveUser } from './users-api-helpers.js';

// 3 - Pagination and search tests: pages, role filters, and keyword matches.
describe('3 - Pagination and search tests', () => {
    test('returns the requested page with pagination metadata', async () => {
        // Arrange: create an admin and three customer records.
        const { browser } = await signIn('admin');
        for (let index = 1; index <= 3; index += 1) {
            await saveUser({
                name: `Page User ${index}`,
                username: `page-user-${index}`,
                email: `page-user-${index}@example.test`
            });
        }

        // Act: request the second page with two records per page.
        const response = await browser
            .get('/api/users')
            .query({ page: 2, limit: 2 });

        // Assert: results and metadata describe the same page.
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);
        expect(response.body.pagination).toEqual({
            page: 2,
            limit: 2,
            totalItems: 4,
            totalPages: 2,
            hasNextPage: false,
            hasPreviousPage: true
        });
    });

    test('filters by role and searches name, username, or email', async () => {
        // Arrange: create records with a searchable value in each supported field.
        const { browser } = await signIn('admin');
        await saveUser({
            name: 'Display Needle',
            username: 'display-user',
            email: 'display@example.test'
        });
        await saveUser({
            name: 'Username User',
            username: 'username-needle',
            email: 'username@example.test'
        });
        await saveUser({
            name: 'Email User',
            username: 'email-user',
            email: 'email-needle@example.test'
        });
        await saveUser({
            name: 'Admin Needle',
            username: 'admin-needle',
            email: 'admin-needle@example.test',
            roleName: 'admin'
        });

        // Act: filter by role, then search each user field separately.
        const roleResponse = await browser
            .get('/api/users')
            .query({ role: 'admin' });
        const nameResponse = await browser
            .get('/api/users')
            .query({ search: 'Display Needle' });
        const usernameResponse = await browser
            .get('/api/users')
            .query({ search: 'username-needle' });
        const emailResponse = await browser
            .get('/api/users')
            .query({ search: 'email-needle' });

        // Assert: each filter returns only the matching users.
        expect(roleResponse.body.data.map((user) => user.role))
            .toEqual(['admin', 'admin']);
        expect(roleResponse.body.data.map((user) => user.email).sort())
            .toEqual([
                'admin-needle@example.test',
                'admin@users-api.test'
            ]);
        expect(nameResponse.body.data[0].name).toBe('Display Needle');
        expect(usernameResponse.body.data[0].username).toBe('username-needle');
        expect(emailResponse.body.data[0].email).toBe('email-needle@example.test');
    });

    test('returns empty results and accurate metadata when nothing matches', async () => {
        // Arrange: sign in as an administrator with no matching test records.
        const { browser } = await signIn('admin');

        // Act: search for a keyword that is not present.
        const response = await browser
            .get('/api/users')
            .query({ search: 'no-such-user' });

        // Assert: the response has no data and zero result pages.
        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
        expect(response.body.pagination).toEqual({
            page: 1,
            limit: 10,
            totalItems: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false
        });
    });
});
