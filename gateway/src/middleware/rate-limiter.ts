import { FastifyRequest, FastifyReply } from 'fastify';
import Redis from 'ioredis';
import { CONFIG } from '../config';

const redis = new Redis(CONFIG.redisUrl);

const LUA_TOKEN_BUCKET = `
  local key = KEYS[1]
  local max_tokens = tonumber(ARGV[1])
  local refill_rate = tonumber(ARGV[2])
  local now = tonumber(ARGV[3])

  local bucket = redis.call('HMGET', key, 'tokens', 'last_refill')
  local tokens = tonumber(bucket[1]) or max_tokens
  local last_refill = tonumber(bucket[2]) or now

  local elapsed = math.max(0, (now - last_refill) / 1000)
  tokens = math.min(max_tokens, tokens + elapsed * refill_rate)

  if tokens < 1 then return 0 end

  tokens = tokens - 1
  redis.call('HMSET', key, 'tokens', tokens, 'last_refill', now)
  redis.call('EXPIRE', key, 60)
  return 1
`;

export async function rateLimiter(request: FastifyRequest, reply: FastifyReply) {
  const key = `ratelimit:${request.ip}`;
  const allowed = await redis.eval(LUA_TOKEN_BUCKET, 1, key, '100', '10', Date.now().toString());
  if (allowed === 0) {
    reply.status(429).send({ error: 'Rate limit exceeded' });
  }
}
