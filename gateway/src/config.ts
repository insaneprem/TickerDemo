export const CONFIG = {
  port: parseInt(process.env.PORT || '8080'),
  engineGrpcUrl: process.env.ENGINE_GRPC_URL || 'localhost:50051',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  databaseUrl: process.env.DATABASE_URL || 'postgres://user:pass@localhost:5432/quantumtrade',
  jwtSecret: process.env.JWT_SECRET || 'quantumtrade-dev-secret',
};
