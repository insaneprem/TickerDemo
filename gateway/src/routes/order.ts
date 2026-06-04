import { FastifyInstance } from 'fastify';
import { engineClient } from '../grpc/client';
import { CircuitBreaker } from '../middleware/circuit-breaker';
import { rateLimiter } from '../middleware/rate-limiter';
import { auth } from '../middleware/auth';
import { v4 as uuidv4 } from 'uuid';

const breaker = new CircuitBreaker();

export async function orderRoutes(app: FastifyInstance) {
  app.post('/api/v1/order', { preHandler: [rateLimiter, auth] }, async (request, reply) => {
    const { symbol, side, type, price, quantity } = request.body as any;
    const user = (request as any).user;

    const response = await breaker.call(() =>
      engineClient.submitOrder({
        request_id: uuidv4(),
        user_id: user.id,
        symbol,
        side: side === 'BUY' ? 0 : 1,
        type: type === 'LIMIT' ? 0 : 1,
        price: price || '0',
        quantity,
        timestamp: Date.now(),
      })
    );

    return reply.send({
      orderId: response.order_id,
      status: response.status,
      filledQuantity: response.filled_quantity,
      remainingQuantity: response.remaining_quantity,
      trades: response.trades,
    });
  });

  app.delete('/api/v1/order/:orderId', { preHandler: [auth] }, async (request, reply) => {
    const { orderId } = request.params as any;
    const { symbol } = request.query as any;
    const user = (request as any).user;

    const response = await breaker.call(() =>
      engineClient.cancelOrder({
        request_id: uuidv4(),
        user_id: user.id,
        symbol: symbol || 'BTC_USDT',
        order_id: parseInt(orderId),
        timestamp: Date.now(),
      })
    );

    return reply.send({ orderId, status: response.status });
  });
}
