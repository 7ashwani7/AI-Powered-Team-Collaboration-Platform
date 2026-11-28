import request from 'supertest';
import { z } from 'zod';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { validateRequest } from '../src/middleware/validate.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { sendSuccess } from '../src/utils/apiResponse.js';
import { parsePagination, buildPaginationMeta } from '../src/utils/pagination.js';
import express from 'express';

describe('Backend Phase 05 Foundation', () => {
  const app = createApp();

  it('GET /api/v1/health returns operational liveness envelope', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('GET /api/v1/ready reports 503 degraded accurately when DB is disconnected', async () => {
    const res = await request(app).get('/api/v1/ready');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.database.connected).toBe(false);
  });

  it('GET unknown route returns standardized 404 JSON error', async () => {
    const res = await request(app).get('/api/v1/non-existent-endpoint');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('pagination utility clamps limits to <= 100 and computes metadata', () => {
    const parsed = parsePagination({ page: '2', limit: '500', sortBy: 'name', sortOrder: 'asc' }, {
      allowedSortFields: ['name', 'createdAt'],
    });
    expect(parsed.page).toBe(2);
    expect(parsed.limit).toBe(100);
    expect(parsed.skip).toBe(100);
    expect(parsed.sort).toEqual({ name: 1 });

    const meta = buildPaginationMeta({ page: 2, limit: 100, total: 500 });
    expect(meta.totalPages).toBe(5);
    expect(meta.hasNext).toBe(true);
    expect(meta.hasPrev).toBe(true);
  });

  it('validateRequest returns 422 with structured field errors on invalid input', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.post(
      '/test',
      validateRequest({
        body: z.object({ name: z.string().min(3) }),
      }),
      (req, res) => sendSuccess(res, req.body)
    );
    testApp.use(errorHandler);

    const res = await request(testApp).post('/test').send({ name: 'a' });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].field).toBe('name');
  });

  it('connects to MongoDB and reports ready status', async () => {
    const mongod = await MongoMemoryServer.create();
    try {
      await connectDB(mongod.getUri());
      const res = await request(app).get('/api/v1/ready');
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('ready');
      expect(res.body.data.database.connected).toBe(true);
    } finally {
      await disconnectDB();
      await mongod.stop();
    }
  }, 60000);
});
