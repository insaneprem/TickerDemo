import { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { CONFIG } from '../config';

const pool = new Pool({ connectionString: CONFIG.databaseUrl });

export async function userRoutes(app: FastifyInstance) {
  app.post('/api/v1/user', async (request, reply) => {
    const { name } = request.body as any;
    const result = await pool.query('INSERT INTO users (name) VALUES ($1) RETURNING id', [name]);
    return reply.status(201).send({ id: result.rows[0].id });
  });

  app.get('/api/v1/user/:id/balances', async (request, reply) => {
    const { id } = request.params as any;
    const result = await pool.query('SELECT asset, available, locked FROM balances WHERE user_id = $1', [id]);
    return reply.send(result.rows);
  });

  app.post('/api/v1/user/:id/deposit', async (request, reply) => {
    const { id } = request.params as any;
    const { asset, amount } = request.body as any;
    await pool.query(
      `INSERT INTO balances (user_id, asset, available, locked) VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, asset) DO UPDATE SET available = balances.available + $3`,
      [id, asset, amount]
    );
    return reply.send({ success: true });
  });
}
