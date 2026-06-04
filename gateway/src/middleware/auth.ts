import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { CONFIG } from '../config';

export async function auth(request: FastifyRequest, reply: FastifyReply) {
  const header = request.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    // Dev mode: allow unauthenticated requests with mock user
    (request as any).user = { id: 1, name: 'dev-user' };
    return;
  }
  try {
    const token = header.slice(7);
    const decoded = jwt.verify(token, CONFIG.jwtSecret) as any;
    (request as any).user = decoded;
  } catch {
    reply.status(401).send({ error: 'Invalid token' });
  }
}
