import { FastifyInstance } from 'fastify';
import { engineClient } from '../grpc/client';
import { Pool } from 'pg';
import { CONFIG } from '../config';

const pool = new Pool({ connectionString: CONFIG.databaseUrl });

export async function marketRoutes(app: FastifyInstance) {
  app.get('/api/v1/depth', async (request, reply) => {
    const { symbol, levels } = request.query as any;
    const response = await engineClient.getDepth({
      symbol: symbol || 'BTC_USDT',
      levels: parseInt(levels || '20'),
    });
    return reply.send(response);
  });

  app.get('/api/v1/trades', async (request, reply) => {
    const { symbol, limit } = request.query as any;
    const result = await pool.query(
      'SELECT * FROM trades WHERE symbol = $1 ORDER BY executed_at DESC LIMIT $2',
      [symbol || 'BTC_USDT', parseInt(limit || '50')]
    );
    return reply.send(result.rows);
  });

  app.get('/api/v1/ticker', async (request, reply) => {
    const { symbol } = request.query as any;
    const result = await pool.query(
      'SELECT price, quantity, executed_at FROM trades WHERE symbol = $1 ORDER BY executed_at DESC LIMIT 1',
      [symbol || 'BTC_USDT']
    );
    return reply.send(result.rows[0] || null);
  });
}
