# QuantumTrade

QuantumTrade is a distributed, high-frequency, polyglot financial order-matching engine with a real-time trading dashboard.

## System Architecture

The project consists of:
- **C++ Matching Engine (`engine/`)**: Pre-allocated memory pool orderbook, gRPC API, hiredis updates and asynchronous Kafka write-ahead log (WAL) logging.
- **API Gateway (`gateway/`)**: Fastify REST router serving rate limiting (Redis Lua), JWT authentication, circuit breakers (protecting gRPC engine calls).
- **DB Filler (`db-filler/`)**: Kafka consumer writing trades to PostgreSQL in ACID transactions.
- **WS Relay (`ws-relay/`)**: Horizontally scalable WebSocket relay publishing live Redis Pub/Sub events.
- **Frontend (`frontend/`)**: Modern dashboard built with Next.js 14, TradingView lightweight-charts, and SVG depth charts.

## Quick Start

### 1. Build and Run
Start the entire local microservices cluster using Docker Compose:
```bash
docker-compose up --build -d
```

### 2. Mock Balances Deposit
The system launches a mock user with ID `1` by default. Click the "Mock Deposit" button on the top-right of the dashboard navbar, or issue REST calls:
```bash
curl -X POST http://localhost:8080/api/v1/user/1/deposit \
  -H "Content-Type: application/json" \
  -d '{"asset":"USDT","amount":10000}'
```

### 3. Verify Health
Verify gateway and engine services:
```bash
curl http://localhost:8080/health
```

Enjoy trading!
