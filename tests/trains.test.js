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
    expect(response.text).toContain('id="trains-search"');
    expect(response.text).toContain('id="trains-type"');
    expect(response.text).toContain('id="trains-operator"');
    expect(response.text).toContain('id="trains-power-source"');
    expect(response.text).toContain('id="trains-sort"');
    expect(response.text).toContain('id="trains-order"');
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
        }),
        expect.objectContaining({
          name: 'search',
          in: 'query',
          schema: expect.objectContaining({ type: 'string', maxLength: 100 })
        }),
        expect.objectContaining({
          name: 'sort',
          in: 'query',
          schema: expect.objectContaining({
            enum: ['id', 'name', 'operator', 'type', 'maxSpeedKmh', 'capacity', 'powerSource']
          })
        }),
        expect.objectContaining({
          name: 'order',
          in: 'query',
          schema: expect.objectContaining({ enum: ['asc', 'desc'] })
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
    expect(responseSchema.query.properties).toEqual(
      expect.objectContaining({
        search: { type: 'string' },
        type: { type: 'string' },
        operator: { type: 'string' },
        powerSource: { type: 'string' },
        sort: expect.objectContaining({ enum: expect.any(Array) }),
        order: { type: 'string', enum: ['asc', 'desc'] }
      })
    );
  });

  test('returns a successful JSON response', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.data).toBeInstanceOf(Array);
    expect(response.body.query).toEqual({
      page: 1,
      limit: 10,
      sort: 'name',
      order: 'asc'
    });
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
    expect(response.body.query).toEqual({
      page: 2,
      limit: 2,
      sort: 'name',
      order: 'asc'
    });
    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 2,
      totalItems: 4,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true
    });
  });

  test('searches train text fields case-insensitively and escapes regex characters', async () => {
    const searchResponse = await request(app).get('/api/trains?search=series');
    const escapedSearchResponse = await request(app).get('/api/trains?search=%2E%2A');

    expect(searchResponse.status).toBe(200);
    expect(searchResponse.body.data).toHaveLength(2);
    expect(searchResponse.body.query.search).toBe('series');
    expect(escapedSearchResponse.status).toBe(200);
    expect(escapedSearchResponse.body.data).toEqual([]);
    expect(escapedSearchResponse.body.pagination.totalItems).toBe(0);
    expect(escapedSearchResponse.body.pagination.totalPages).toBe(0);
  });

  test('applies exact schema-field filters and sorting', async () => {
    const response = await request(app).get(
      '/api/trains?type=Limited%20Express&operator=JR%20East&powerSource=Electric&sort=capacity&order=desc'
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe('series-e353');
    expect(response.body.query).toEqual({
      page: 1,
      limit: 10,
      type: 'Limited Express',
      operator: 'JR East',
      powerSource: 'Electric',
      sort: 'capacity',
      order: 'desc'
    });
  });

  test('returns an empty result and accurate pagination for unmatched filters', async () => {
    const response = await request(app).get(
      '/api/trains?page=2&type=Not%20a%20train'
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 10,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false
    });
  });

  test.each([
    ['?page=abc', /page must be an integer/],
    ['?page=1.5', /page must be an integer/],
    ['?page=0', /page must be an integer/],
    ['?limit=abc', /limit must be an integer/],
    ['?limit=2.5', /limit must be an integer/],
    ['?limit=0', /limit must be an integer/],
    ['?limit=51', /limit must be an integer/],
    ['?type=Limited&type=Steam', /type must be a single string/],
    ['?search=one&search=two', /search must be a single string/],
    ['?sort=invalid', /sort must be one of/],
    ['?order=up', /order must be either asc or desc/],
    ['?unsupported=value', /Unknown query parameter/]
  ])('rejects invalid query %s', async (query, errorMessage) => {
    const response = await request(app).get(`/api/trains${query}`);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(errorMessage);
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
