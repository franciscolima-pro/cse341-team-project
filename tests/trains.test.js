import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

describe('GET /api/trains', () => {
  test('renders train pagination controls on the trains page', async () => {
    const response = await request(app).get('/trains');

    expect(response.status).toBe(200);
    expect(response.text).toContain('id="trains-previous"');
    expect(response.text).toContain('id="trains-next"');
    expect(response.text).toContain('id="trains-page-info"');
    expect(response.text).toContain('id="trains-empty"');
    expect(response.text).toContain('id="trains-error"');
  });

  test('documents train pagination parameters and response shapes', async () => {
    const response = await request(app).get('/api-docs.json');
    const operation = response.body.paths['/api/trains'].get;
    const responseSchema =
      response.body.components.schemas.TrainListResponse.properties;

    expect(response.status).toBe(200);
    expect(operation.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'page',
          in: 'query',
          schema: expect.objectContaining({
            type: 'integer',
            minimum: 1,
            default: 1
          })
        }),
        expect.objectContaining({
          name: 'limit',
          in: 'query',
          schema: expect.objectContaining({
            type: 'integer',
            minimum: 1,
            maximum: 50,
            default: 10
          })
        })
      ])
    );
    expect(operation.responses).toHaveProperty('200');
    expect(operation.responses).toHaveProperty('400');
    expect(operation.responses).toHaveProperty('500');
    expect(responseSchema).toHaveProperty('data');
    expect(responseSchema).toHaveProperty('query');
    expect(responseSchema).toHaveProperty('pagination');
    expect(responseSchema.pagination.properties).toEqual(
      expect.objectContaining({
        hasNextPage: { type: 'boolean' },
        hasPreviousPage: { type: 'boolean' }
      })
    );
  });

  test('returns a successful JSON response', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.data).toBeInstanceOf(Array);
    expect(response.body.query).toEqual({ page: 1, limit: 10 });
    expect(response.body.pagination).toEqual(
      expect.objectContaining({
        page: 1,
        limit: 10,
        totalItems: expect.any(Number),
        totalPages: expect.any(Number),
        hasNextPage: expect.any(Boolean),
        hasPreviousPage: false
      })
    );
  });

  test('returns the trains from the starter data', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(4);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'series-e353',
          name: 'Series E353 Limited Express',
          powerSource: 'Electric'
        })
      ])
    );
  });

  test('returns the requested page with pagination metadata', async () => {
    const response = await request(app).get('/api/trains?page=2&limit=2');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.query).toEqual({ page: 2, limit: 2 });
    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 2,
      totalItems: 4,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true
    });
  });

  test.each([
    '?page=abc',
    '?page=1.5',
    '?page=0',
    '?limit=abc',
    '?limit=2.5',
    '?limit=0',
    '?limit=51'
  ])('rejects invalid pagination query %s', async (query) => {
    const response = await request(app).get(`/api/trains${query}`);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/page must be an integer/);
  });

  test('returns a train added to the test database', async () => {
    await getDb().collection('trains').insertOne({
      id: 'test-express',
      name: 'Test Express',
      operator: 'Test Railway'
    });

    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'test-express',
          name: 'Test Express'
        })
      ])
    );
  });
});
