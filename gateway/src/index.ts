import Fastify from 'fastify';
import cors from '@fastify/cors';
import { CONFIG } from './config';
import { orderRoutes } from './routes/order';
import { marketRoutes } from './routes/market';
import { userRoutes } from './routes/user';

const app = Fastify({ logger: true });

app.register(cors, { origin: true });
app.register(orderRoutes);
app.register(marketRoutes);
app.register(userRoutes);

app.get('/health', async () => ({ status: 'OK', timestamp: new Date().toISOString() }));

const start = async () => {
  try {
    await app.listen({ port: CONFIG.port, host: '0.0.0.0' });
    console.log(`QuantumTrade Gateway listening on :${CONFIG.port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
