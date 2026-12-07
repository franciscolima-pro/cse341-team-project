import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('GET /api/trips Feature Set 1 Task 3', () => {
    test('returns the requested page with its records and pagination metadata', async () => {
        const response = await request(app)
            .get('/api/trips')
            .query({ page: 2, limit: 4 });

        expect(response.status).toBe(200);
        expect(response.body.trips.map((trip) => trip.id)).toEqual([
            'sakura-valley',
            'winter-wetlands'
        ]);
        expect(response.body.pagination).toEqual({
            page: 2,
            limit: 4,
            totalItems: 6,
            totalPages: 2,
            hasNextPage: false,
            hasPreviousPage: true
        });
    });

    test('filters trips by region', async () => {
        const response = await request(app)
            .get('/api/trips')
            .query({ region: 'central' });

        expect(response.status).toBe(200);
        expect(response.body.trips.map((trip) => trip.id)).toEqual([
            'alpine-panorama',
            'gorge-explorer'
        ]);
        expect(response.body.query.region).toBe('central');
        expect(response.body.pagination.totalItems).toBe(2);
    });

    test('filters trips by season', async () => {
        const response = await request(app)
            .get('/api/trips')
            .query({ season: 'autumn' });

        expect(response.status).toBe(200);
        expect(response.body.trips.map((trip) => trip.id)).toEqual([
            'alpine-panorama',
            'gorge-explorer',
            'romantic-gorge'
        ]);
        expect(response.body.query.season).toBe('autumn');
        expect(response.body.pagination.totalItems).toBe(3);
    });

    test('searches trip descriptions by keyword', async () => {
        const response = await request(app)
            .get('/api/trips')
            .query({ q: 'coastline' });

        expect(response.status).toBe(200);
        expect(response.body.trips.map((trip) => trip.id)).toEqual([
            'coastal-breeze'
        ]);
        expect(response.body.query.q).toBe('coastline');
        expect(response.body.pagination.totalItems).toBe(1);
    });

    test('returns an empty result page when no trips match', async () => {
        const response = await request(app)
            .get('/api/trips')
            .query({ q: 'no-trip-matches-this-phrase' });

        expect(response.status).toBe(200);
        expect(response.body.trips).toEqual([]);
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
