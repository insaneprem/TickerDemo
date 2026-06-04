# QuantumTrade — Complete System Design Guide

> **Purpose**: After reading this guide, you should be able to answer *any* interview question about this project — architecture, data flow, design decisions, trade-offs, every microservice, every data structure, every protocol. No codebase reading required.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [High-Level Architecture (HLD)](#2-high-level-architecture-hld)
3. [Technology Stack Summary](#3-technology-stack-summary)
4. [Infrastructure & Deployment](#4-infrastructure--deployment)
5. [Component Deep Dives](#5-component-deep-dives)
   - 5.1 [C++ Matching Engine](#51-c-matching-engine)
   - 5.2 [API Gateway (Node.js/Fastify)](#52-api-gateway-nodejsfastify)
   - 5.3 [DB-Filler (Kafka Consumer)](#53-db-filler-kafka-consumer)
   - 5.4 [WS-Relay (WebSocket Server)](#54-ws-relay-websocket-server)
   - 5.5 [Frontend (Next.js)](#55-frontend-nextjs)
6. [Protocol Buffers (gRPC Contract)](#6-protocol-buffers-grpc-contract)
7. [End-to-End Data Flow](#7-end-to-end-data-flow)
8. [Data Structures & Algorithms](#8-data-structures--algorithms)
9. [Design Patterns Used](#9-design-patterns-used)
10. [Resilience & Fault Tolerance](#10-resilience--fault-tolerance)
11. [Observability & Monitoring](#11-observability--monitoring)
12. [Security](#12-security)
13. [Scalability Considerations](#13-scalability-considerations)
14. [Database Schema](#14-database-schema)
15. [Interview Q&A (55+ Questions)](#15-interview-qa-55-questions)

---

## 1. Project Overview

**QuantumTrade** is a **distributed, polyglot, high-frequency financial order-matching system** with a real-time trading dashboard. It simulates a production-grade cryptocurrency exchange (e.g., Binance, Coinbase Pro) at a smaller scale.

### What It Does
- Accepts buy/sell orders for trading pairs (e.g., `BTC_USDT`)
- Matches orders in real-time using a **price-time priority** algorithm
- Uses **fixed-point arithmetic** (int64 × 10⁸) to avoid floating-point precision bugs
- Publishes order events to a **Kafka WAL** for durability and crash recovery
- Broadcasts trade events and depth updates to connected frontends via **WebSocket**
- Persists all executed trades and updates user balances into **PostgreSQL** in ACID transactions
- Provides a professional trading dashboard with TradingView candlestick charts, SVG depth charts, live order book, and trade history

### Why It's Impressive

| Aspect | Detail |
|--------|--------|
| **Polyglot** | C++20 engine, TypeScript gateway/services, React/Next.js frontend |
| **Low-latency** | C++ engine with dual pre-allocated memory pools (Orders + Limits), O(log n) matching |
| **Fixed-point** | `int64_t × 10⁸` scaling — eliminates all floating-point precision issues |
| **Event-driven** | Dual Kafka topics (order-events + trade-events), Redis Pub/Sub, WebSocket relay |
| **Production patterns** | Circuit breaker, token-bucket rate limiter, JWT auth, Prometheus histograms, Dead Letter Queue, idempotency, WAL replay |
| **Containerized** | Full Docker Compose orchestration with health checks, multi-stage builds |

---

## 2. High-Level Architecture (HLD)

```mermaid
graph TB
    subgraph Client["🖥️ Client Layer"]
        FE["Next.js Frontend<br/>:3000"]
    end

    subgraph Gateway["🚪 API Layer"]
        GW["Fastify Gateway<br/>:8080"]
    end

    subgraph Core["⚡ Core Engine"]
        ENG["C++ Matching Engine<br/>gRPC :50051<br/>Prometheus :9090"]
    end

    subgraph Messaging["📨 Messaging Layer"]
        KAFKA["Kafka<br/>:9092<br/>Topics: order-events, trade-events"]
        REDIS["Redis<br/>:6379"]
    end

    subgraph Persistence["💾 Persistence Layer"]
        PG["PostgreSQL<br/>:5432"]
    end

    subgraph Relay["📡 Real-Time Layer"]
        WSR["WS-Relay<br/>:9000"]
    end

    subgraph Workers["⚙️ Worker Layer"]
        DBF["DB-Filler<br/>Kafka Consumer + DLQ"]
    end

    FE -->|"REST API"| GW
    FE <-->|"WebSocket"| WSR
    GW -->|"gRPC (Protobuf)"| ENG
    GW -->|"Token Bucket<br/>Rate Limiting"| REDIS
    ENG -->|"order-events (WAL)"| KAFKA
    ENG -->|"trade-events (Fills)"| KAFKA
    ENG -->|"PUBLISH depth:* trade:*"| REDIS
    REDIS -->|"psubscribe depth:* trade:*"| WSR
    KAFKA -->|"Consume trade-events"| DBF
    DBF -->|"INSERT trades<br/>UPDATE balances"| PG
```

### Component-to-Port Mapping

| Service | Port | Protocol | Purpose |
|---------|------|----------|---------|
| Frontend | 3000 | HTTP | Next.js dashboard |
| Gateway | 8080 | HTTP/REST | API entry point |
| Engine | 50051 | gRPC | Order matching |
| Engine Metrics | 9090 | HTTP | Prometheus `/metrics` |
| WS-Relay | 9000 | WebSocket | Live depth + trade updates |
| Kafka | 9092 | TCP | Event streaming (2 topics) |
| Redis | 6379 | RESP | Pub/Sub + rate limiting |
| PostgreSQL | 5432 | TCP | Trade persistence + balances |
| Zookeeper | 2181 | TCP | Kafka coordination |

---

## 3. Technology Stack Summary

| Layer | Technology | Language | Why |
|-------|-----------|----------|-----|
| **Matching Engine** | Custom C++20, gRPC, librdkafka, hiredis, prometheus-cpp | C++ | Maximum performance — microsecond matching, zero-copy memory pools, no GC pauses, fixed-point arithmetic |
| **API Gateway** | Fastify, @grpc/grpc-js, ioredis, jsonwebtoken, pg | TypeScript | Async I/O, plugin ecosystem, easy middleware composition |
| **DB-Filler** | KafkaJS, pg (node-postgres) | TypeScript | Consumer with ACID transactions, retry logic, DLQ |
| **WS-Relay** | ws, ioredis (psubscribe) | TypeScript | Lightweight WebSocket fanout, horizontally scalable |
| **Frontend** | Next.js 14, React 18, TailwindCSS, TradingView lightweight-charts, lucide-react | TypeScript/TSX | SSR, modern React, professional charting |
| **Database** | PostgreSQL 16 | SQL | ACID transactions, rich indexing |
| **Message Broker** | Apache Kafka (Confluent 7.5) | — | Durable WAL, dual topics, replay capability |
| **Cache/Pub-Sub** | Redis 7 | — | Sub-ms pub/sub, Lua scripting for token bucket |
| **Orchestration** | Docker Compose 3.8 | YAML | Single-command deployment |
| **Serialization** | Protocol Buffers (proto3) | — | Strongly typed, cross-language RPC |
| **Monitoring** | prometheus-cpp (pull model) | — | Counter, Histogram, Gauge with Prometheus exposition format |

---

## 4. Infrastructure & Deployment

### Docker Compose Dependency Graph

```mermaid
graph LR
    ZK["Zookeeper"] --> K["Kafka"]
    K --> ENG["Engine"]
    R["Redis"] --> ENG
    ENG --> GW["Gateway"]
    R --> GW
    PG["PostgreSQL"] --> GW
    K --> DBF["DB-Filler"]
    PG --> DBF
    R --> WSR["WS-Relay"]
    GW --> FE["Frontend"]
    WSR --> FE
```

### Health Checks

| Service | Health Check | Interval |
|---------|-------------|----------|
| PostgreSQL | `pg_isready -U user -d quantumtrade` | 3s |
| Redis | `redis-cli ping` | 3s |
| Kafka | `kafka-topics.sh --bootstrap-server kafka:9092 --list` | 5s |

Services use `condition: service_healthy` to enforce startup order.

### Build Strategies

| Service | Base Image | Build Strategy | Notes |
|---------|-----------|----------------|-------|
| Engine | `alpine:3.18` | **Multi-stage**: Build with full dev libs → Runtime with only shared libs | Builds prometheus-cpp from source, uses Alpine for minimal image |
| Gateway | `node:20-alpine` | Multi-stage: `npm install` + `tsc` → prod `npm install --only=production` | Proto file copied into build context |
| DB-Filler | `node:20-alpine` | Multi-stage: Same pattern | |
| WS-Relay | `node:20-alpine` | Multi-stage: Same pattern | |
| Frontend | `node:20-alpine` | Multi-stage: `npm run build` → copy `.next` bundle | |

---

## 5. Component Deep Dives

### 5.1 C++ Matching Engine

> The heart of the system. A low-latency order matching engine written in **C++20** with fixed-point arithmetic.

#### 5.1.1 Entry Point — [main.cpp](file:///d:/Coding/Google%20Trading/engine/src/main.cpp)

**Startup Sequence:**

```
┌─────────────────────────────────────────────────────────────────┐
│                        main() Startup                           │
├─────────────────────────────────────────────────────────────────┤
│ 1. Read env: KAFKA_BROKERS, REDIS_URL, GRPC_PORT, METRICS_PORT │
│ 2. Create MatchingEngineCore (in-memory engine)                 │
│ 3. LogReplayer(kafka, "order-events").replay(engine)   ← WAL   │
│ 4. Metrics::instance(metrics_port) — Prometheus on :9090        │
│ 5. RedisPublisher(redis_url) — hiredis connection               │
│ 6. AsyncProducer(kafka, "order-events") — WAL producer          │
│ 7. AsyncProducer(kafka, "trade-events") — trade producer        │
│ 8. MatchingServiceImpl(engine, producers, redis)                │
│ 9. gRPC Server → builder.BuildAndStart() on :50051             │
│ 10. Detached poll thread → flush Kafka producers every 5ms      │
│ 11. server->Wait() — block main thread                          │
└─────────────────────────────────────────────────────────────────┘
```

**Key design detail**: There are **two separate Kafka producers**:
- `order_producer` → writes to `order-events` topic (the **WAL** — used for replay)
- `trade_producer` → writes to `trade-events` topic (consumed by DB-Filler for persistence)

A **detached poll thread** runs every 5ms calling `poll()` on both producers to trigger delivery report callbacks and flush buffered messages.

#### 5.1.2 Fixed-Point Arithmetic — [types/common.h](file:///d:/Coding/Google%20Trading/engine/src/types/common.h)

> **Critical design decision**: All prices and quantities are stored as `int64_t` with a scaling factor of **10⁸ (100,000,000)**.

```cpp
using Price    = int64_t;   // Fixed-point: actual_price × 10^8
using Quantity = int64_t;   // Fixed-point: actual_qty × 10^8
using OrderId  = uint64_t;
using UserId   = uint64_t;

constexpr int64_t SCALING_FACTOR = 100000000LL; // 10^8
```

**Conversion functions:**
- `stringToFixed("65432.50")` → `6543250000000` (65432.50 × 10⁸)
- `fixedToString(6543250000000)` → `"65432.50000000"`

The `stringToFixed` function handles decimal parts by padding/truncating to exactly 8 decimal digits, then combining integer and decimal parts.

> **Why fixed-point instead of `double`?**
> - `double` has ~15-16 significant digits of precision. Financial calculations like `0.1 + 0.2 = 0.30000000000000004` are unacceptable.
> - `int64_t` arithmetic is exact, deterministic, and faster (integer ALU vs FPU).
> - This is what **every production exchange** (Binance, NYSE, etc.) does internally.
> - 10⁸ scaling supports 8 decimal places — sufficient for crypto (BTC goes to satoshi = 10⁻⁸).

#### 5.1.3 OrderBook Data Structure — [orderbook/](file:///d:/Coding/Google%20Trading/engine/src/orderbook)

The orderbook is the most performance-critical data structure:

```
BIDS (buy orders)                    ASKS (sell orders)
sorted DESCENDING (std::greater)     sorted ASCENDING (std::less)
─────────────────────────           ─────────────────────────
│ 6543250000000 │ Limit* │ → O1→O2→O3    │ 6543300000000 │ Limit* │ → O7
│ 6543200000000 │ Limit* │ → O4           │ 6543350000000 │ Limit* │ → O8→O9
│ 6543150000000 │ Limit* │ → O5→O6        │ 6543400000000 │ Limit* │ → O10
│   ...         │        │                │   ...         │        │
```

##### Core Types:

**`Order`** ([order.h](file:///d:/Coding/Google%20Trading/engine/src/orderbook/order.h)):
```cpp
struct Order {
    OrderId   id = 0;
    UserId    user_id = 0;
    Side      side = Side::BUY;       // BUY or SELL
    Type      type = Type::LIMIT;     // LIMIT or MARKET
    Price     price = 0;              // Fixed-point (×10⁸)
    Quantity  quantity = 0;           // Original quantity (×10⁸)
    Quantity  filled_quantity = 0;    // How much has been filled
    uint64_t  timestamp = 0;

    // Intrusive doubly-linked list pointers
    Order* prev = nullptr;
    Order* next = nullptr;

    Quantity remaining() const { return quantity - filled_quantity; }
};
```

> **Why intrusive linked list?** Each `Order` carries its own `prev`/`next` pointers. This means:
> - No separate node allocation (the `Order` IS the node)
> - Zero additional heap allocations beyond the memory pool
> - O(1) removal when you have a pointer to the order
> - Better cache locality

**`Limit`** ([limit.h](file:///d:/Coding/Google%20Trading/engine/src/orderbook/limit.h)):
```cpp
struct Limit {
    Price    price = 0;
    Quantity total_volume = 0;
    size_t   order_count = 0;
    Order*   head = nullptr;    // FIFO: first order (oldest)
    Order*   tail = nullptr;    // FIFO: last order (newest)

    void add_order(Order* order);    // Append to tail
    void remove_order(Order* order); // Unlink from list
    Order* pop_front();              // Remove and return head
};
```

A `Limit` is a single price level — a doubly-linked list of `Order` nodes at that price. Orders are appended to the tail (**FIFO = price-time priority**).

**`OrderBook`** ([orderbook.h](file:///d:/Coding/Google%20Trading/engine/src/orderbook/orderbook.h)):
```cpp
class OrderBook {
    std::string symbol_;
    std::map<Price, Limit*, std::greater<Price>> bids_;  // Highest first
    std::map<Price, Limit*, std::less<Price>>    asks_;  // Lowest first
    std::unordered_map<OrderId, Order*> order_map_;      // O(1) by ID

    MemoryPool<Order> order_pool_;    // Pre-allocated (default: 100,000 slots)
    MemoryPool<Limit> limit_pool_;    // Pre-allocated (default: 10,000 slots)
    uint64_t next_trade_id_ = 1;     // Auto-incrementing trade IDs
};
```

> **Key difference from naive implementations**: This orderbook has **two** memory pools — one for `Order` objects and one for `Limit` objects. Both the price levels AND the orders within them are pool-allocated.

> **Why `std::map` with `Limit*` (pointers) instead of `Limit` (values)?** The `Limit` objects are allocated from the `limit_pool_`. The map stores pointers to pool-allocated limits. This ensures: (1) Limits are never copied/moved when the map rebalances. (2) Pointers to Limits remain stable. (3) Deallocation returns to the pool, not the heap.

#### 5.1.4 Dual Memory Pools — [memory_pool.h](file:///d:/Coding/Google%20Trading/engine/src/orderbook/memory_pool.h)

```cpp
template<typename T>
class MemoryPool {
    std::vector<T> pool_;        // Contiguous block of pre-allocated slots
    std::vector<T*> free_list_;  // Stack of available slot pointers

    T* allocate();       // Pop from free_list_ → O(1)
    void deallocate(T*); // Push to free_list_  → O(1)

    size_t used() const;
    size_t capacity() const;
};
```

**Two pools exist:**
| Pool | Default Capacity | Object Size | Total Memory |
|------|-----------------|-------------|-------------|
| `order_pool_` | 100,000 Orders | ~80 bytes | ~8 MB |
| `limit_pool_` | 10,000 Limits | ~40 bytes | ~400 KB |

> **Why two pools?** Orders and Limits have different lifetimes and sizes. Orders are created/destroyed frequently (one per user submission), while Limits are created/destroyed less often (only when a price level becomes empty or new). Separate pools prevent fragmentation between the two types.

> **Limitation**: The pool has a fixed capacity and throws `std::runtime_error("MemoryPool exhausted")` if full. Production systems would dynamically grow by adding new blocks.

#### 5.1.5 Matching Algorithm — [orderbook.cpp](file:///d:/Coding/Google%20Trading/engine/src/orderbook/orderbook.cpp)

The matching algorithm implements **price-time priority**:

```
add_order(id, user_id, side, type, price, qty, ts):
    1. Allocate Order from order_pool_
    2. Initialize all fields, store in order_map_[id]

    3. IF side == BUY:
         WHILE order has remaining AND asks_ is not empty:
           best_ask = asks_.begin()  // Lowest ask (sorted ascending)
           IF type == LIMIT AND price < best_ask.price: BREAK  // Too expensive

           WHILE best_ask has orders AND order has remaining:
             maker = best_ask.head  // FIFO — oldest order first
             fill_qty = min(order.remaining(), maker.remaining())

             order.filled_quantity += fill_qty
             maker.filled_quantity += fill_qty
             best_ask.total_volume -= fill_qty

             Emit MatchTrade { trade_id++, maker_id, taker_id, price, qty, ... }

             IF maker fully filled:
               Remove from limit, erase from order_map_, deallocate to pool

           IF best_ask is empty: deallocate Limit, erase from asks_

       ELSE (SELL):
         Mirror logic against bids_ (highest bid first)

    4. IF order has remaining:
         IF type == MARKET: discard (deallocate, no resting)
         IF type == LIMIT: place on book (get_or_create_limit, add_order)
       ELSE:
         Fully filled → deallocate to pool

    5. RETURN vector<MatchTrade>
```

**Important behaviors:**
- **Market orders never rest on the book** — if they can't be fully filled, the unfilled remainder is discarded
- **Limit orders rest if partially filled** — placed at their limit price on the appropriate side
- **Fully filled orders are immediately deallocated** back to the memory pool
- **Empty price levels are cleaned up** — Limit deallocated to pool, entry erased from map

#### 5.1.6 Matching Engine Core — [matching_engine.cpp](file:///d:/Coding/Google%20Trading/engine/src/engine/matching_engine.cpp)

The `MatchingEngineCore` wraps multiple `OrderBook` instances with:

**Thread Safety — `std::shared_mutex` (Reader-Writer Lock):**
```cpp
// Write operations (exclusive lock)
std::unique_lock lock(mutex_);    // submit_order, cancel_order

// Read operations (shared lock)  
std::shared_lock lock(mutex_);    // get_depth
```

> **Why `shared_mutex` instead of plain `mutex`?** Multiple `GetDepth` (read-only) requests can proceed concurrently without blocking each other. Only write operations (`submit_order`, `cancel_order`) require exclusive access. This significantly improves read throughput in a system where depth queries are much more frequent than order submissions.

**Idempotency Check:**
```cpp
std::unordered_map<UserId, uint64_t> last_sequence_;

// In submit_order:
auto seq_it = last_sequence_.find(user_id);
if (seq_it != last_sequence_.end() && timestamp <= seq_it->second) {
    assigned_id = 0;
    return {};  // Duplicate — skip silently
}
last_sequence_[user_id] = timestamp;
```

> **Why idempotency?** If the gateway retries a gRPC call (due to network timeout), the engine could execute the same order twice. The `last_sequence_` map tracks the latest timestamp per user — any request with a timestamp ≤ the last seen is rejected as a duplicate. This is skipped during `recovery_mode` (WAL replay).

**Multi-Symbol Support:**
```cpp
std::unordered_map<std::string, std::unique_ptr<OrderBook>> books_;

OrderBook* get_or_create_book(const std::string& symbol) {
    // Lazy creation — first order for "ETH_USDT" creates the book
}
```

#### 5.1.7 gRPC Service — [service_impl.cpp](file:///d:/Coding/Google%20Trading/engine/src/grpc/service_impl.cpp)

The service implements three RPCs and orchestrates **all side effects**:

##### `SubmitOrder` RPC — The Most Complex Flow:

```
1. Parse request → convert string prices to fixed-point
2. Call engine.submit_order() → get MatchTrade[] and assigned_id
3. If assigned_id == 0 → duplicate, return REJECTED
4. Calculate filled/remaining quantities
5. Determine status: NEW / PARTIALLY_FILLED / FILLED
6. Produce order request (protobuf bytes) to "order-events" Kafka topic (WAL)
7. For each trade:
   a. Build TradeEvent proto and add to response
   b. Build JSON string for the trade
   c. Produce JSON to "trade-events" Kafka topic
   d. PUBLISH JSON to Redis "trade:{symbol}" channel
8. Get updated depth snapshot (20 levels)
9. Build depth JSON
10. PUBLISH depth JSON to Redis "depth:{symbol}" channel
11. Record metrics: order counter + latency histogram
12. Return OrderResponse
```

> **Dual Kafka topic publishing**: The WAL (`order-events`) stores serialized protobuf for replay. The trade topic (`trade-events`) stores JSON for the DB-Filler consumer. Different formats for different consumers.

> **Redis publishes TWO channels per order**: `trade:{symbol}` (individual trade) AND `depth:{symbol}` (full depth snapshot). The WS-Relay subscribes to both patterns.

##### `CancelOrder` RPC:
```
1. Call engine.cancel_order(symbol, order_id)
2. If not found → REJECTED
3. Produce cancel event to "order-events" WAL
4. Publish updated depth to Redis "depth:{symbol}"
5. Record latency metric
6. Return CANCELLED status
```

##### `GetDepth` RPC:
```
1. Call engine.get_depth(symbol, levels) — shared lock (concurrent reads OK)
2. Convert fixed-point prices to strings
3. Return DepthResponse with bids/asks DepthLevel arrays
```

#### 5.1.8 Kafka WAL & Log Replayer

##### Async Producer — [async_producer.cpp](file:///d:/Coding/Google%20Trading/engine/src/kafka/async_producer.cpp)

- Uses **librdkafka** (C/C++ Kafka client — fastest available)
- Configured for low-latency:
  - `linger.ms = 5` — wait max 5ms before flushing
  - `batch.num.messages = 1000` — batch up to 1000 messages
  - `queue.buffering.max.messages = 100000` — buffer up to 100K messages
- Has a **delivery report callback** that logs failures
- The main thread runs `poll()` every 5ms on a detached thread to process callbacks

##### Log Replayer — [log_replayer.cpp](file:///d:/Coding/Google%20Trading/engine/src/kafka/log_replayer.cpp)

On engine startup (before accepting new orders):

```
1. Create Kafka consumer with unique group.id
   (hash of brokers + topic + current time — ensures fresh offset)
2. Assign partition 0 at OFFSET_BEGINNING
3. Loop: consume messages with 1s timeout
   a. Parse protobuf: SubmitOrderRequest.ParseFromArray(payload)
   b. Convert string fields to fixed-point
   c. Call engine.submit_order(..., recovery_mode=true)
      - recovery_mode=true skips idempotency check
      - Side effects (Kafka produce, Redis publish) NOT triggered
   d. Increment counter
4. On timeout (no more messages) → break
5. Return count of replayed events
```

> **WAL replay replays ORDERS not trades**: Unlike systems that replay trade fills, this engine replays the original `SubmitOrderRequest` protobuf. This means the matching engine re-executes the matching algorithm and reconstructs the exact orderbook state, including **unfilled resting orders**. This is more complete than replaying only fills.

> **Unique group.id per replay**: Uses a hash-based temp group ID so each replay starts fresh from offset 0, unaffected by previous consumer group positions.

#### 5.1.9 Redis Publisher — [publisher.cpp](file:///d:/Coding/Google%20Trading/engine/src/redis/publisher.cpp)

- Uses **hiredis** (C Redis client — lowest latency)
- Parses `redis://host:port` URL
- Has **automatic reconnection**: if a PUBLISH fails (returns NULL), it reconnects
- Publishes to two channel patterns:
  - `depth:{symbol}` — full orderbook depth (20 levels bids + asks)
  - `trade:{symbol}` — individual trade events

#### 5.1.10 Prometheus Metrics — [prometheus.h](file:///d:/Coding/Google%20Trading/engine/src/metrics/prometheus.h) / [prometheus.cpp](file:///d:/Coding/Google%20Trading/engine/src/metrics/prometheus.cpp)

Uses the **prometheus-cpp** library (built from source in Docker):

| Metric | Type | Description |
|--------|------|-------------|
| `quantumtrade_orders_total` | Counter (labeled) | Orders by `{symbol, side, type}` |
| `quantumtrade_order_matching_latency_us` | Histogram | Microsecond latency with buckets: 1, 2.5, 5, 7.5, 10, 15, 20, 30, 50, 100, 250, 500, 1000 μs |
| `quantumtrade_memory_pool_objects` | Gauge (labeled) | Pool usage by `{pool, type}`: orders/limits × used/capacity |

> **Why prometheus-cpp instead of hand-rolled?** Provides proper histogram buckets (essential for latency percentile analysis: p50, p95, p99), labeled counters (per-symbol metrics), and the standard `/metrics` HTTP exposition endpoint via the pull model.

The `Exposer` starts an HTTP server on port 9090 that Prometheus scrapes.

---

### 5.2 API Gateway (Node.js/Fastify)

> The REST API layer between the frontend and the C++ engine.

#### 5.2.1 Server Setup — [index.ts](file:///d:/Coding/Google%20Trading/gateway/src/index.ts)

- **Framework**: Fastify with CORS enabled (`@fastify/cors`)
- **Health endpoint**: `GET /health` → `{ status: 'OK', timestamp: '...' }`
- Three route modules (no prefix — routes define their own `/api/v1/` paths):
  - `orderRoutes` — order placement and cancellation
  - `marketRoutes` — depth, trades, ticker
  - `userRoutes` — user creation, balances, deposits

#### 5.2.2 gRPC Client — [client.ts](file:///d:/Coding/Google%20Trading/gateway/src/grpc/client.ts)

- Dynamically loads [quantumtrade.proto](file:///d:/Coding/Google%20Trading/proto/quantumtrade.proto)
- Creates `MatchingEngine` client (not `TradingService` — matches the proto `service MatchingEngine`)
- Exposes three promisified methods:

```typescript
export const engineClient = {
  submitOrder: promisify(rawClient.SubmitOrder),
  cancelOrder: promisify(rawClient.CancelOrder),
  getDepth:    promisify(rawClient.GetDepth),
};
```

The `promisify` wrapper converts callback-style gRPC into `async/await` Promises.

#### 5.2.3 Middleware Stack

##### JWT Authentication — [auth.ts](file:///d:/Coding/Google%20Trading/gateway/src/middleware/auth.ts)

```
Request → Check Authorization header
        → If no "Bearer " prefix: default to { id: 1, name: 'dev-user' } (demo mode)
        → If token present: jwt.verify(token, JWT_SECRET)
           → Success: extract user object from payload
           → Failure: 401 "Invalid token"
```

##### Token Bucket Rate Limiter — [rate-limiter.ts](file:///d:/Coding/Google%20Trading/gateway/src/middleware/rate-limiter.ts)

Uses a **Redis Lua script** implementing a **token bucket algorithm**:

```lua
local key = KEYS[1]              -- "ratelimit:{ip}"
local max_tokens = ARGV[1]       -- 100
local refill_rate = ARGV[2]      -- 10 tokens/sec
local now = ARGV[3]              -- current timestamp ms

-- Get current bucket state
local tokens = current_tokens or max_tokens
local last_refill = last_refill_time or now

-- Refill tokens based on elapsed time
local elapsed = (now - last_refill) / 1000  -- seconds
tokens = min(max_tokens, tokens + elapsed * refill_rate)

-- Try to consume 1 token
if tokens < 1 then return 0 end   -- REJECTED (429)

tokens = tokens - 1
-- Store updated state with 60s TTL
HMSET key tokens, last_refill
EXPIRE key 60
return 1                          -- ALLOWED
```

> **Why token bucket instead of fixed window?**
> - **Fixed window** (100 req/min): Allows 100 requests at :59 and 100 more at :01 = 200 in 2 seconds.
> - **Token bucket** (10 tokens/sec, max 100): Smooth rate limiting. Tokens refill continuously at 10/sec. Allows bursts up to 100 but sustained rate is capped at 10/sec.
> - The Lua script is atomic — no race conditions between check-and-decrement.

**Config**: max_tokens = 100, refill_rate = 10/sec, keyed by IP address.

##### Circuit Breaker — [circuit-breaker.ts](file:///d:/Coding/Google%20Trading/gateway/src/middleware/circuit-breaker.ts)

```
States:
┌──────────┐  5 failures   ┌──────────┐  10s timeout  ┌───────────┐
│  CLOSED  │ ────────────► │   OPEN   │ ────────────► │ HALF_OPEN │
│ (normal) │               │ (reject) │               │  (probe)  │
└──────────┘               └──────────┘               └───────────┘
      ▲                                                     │
      │                    success                          │
      └─────────────────────────────────────────────────────┘
                           failure → back to OPEN
```

| Config | Value |
|--------|-------|
| Failure threshold | 5 consecutive failures |
| Reset timeout | 10 seconds |

#### 5.2.4 Routes

##### Order Routes — [order.ts](file:///d:/Coding/Google%20Trading/gateway/src/routes/order.ts)

**`POST /api/v1/order`**:
1. `preHandler`: rate limiter + auth middleware (both run before handler)
2. Generate `request_id` using `uuid.v4()`
3. Map `side` string ("BUY"/"SELL") to protobuf enum (0/1)
4. Map `type` string ("LIMIT"/"MARKET") to protobuf enum (0/1)
5. Circuit breaker wraps `engineClient.submitOrder()`
6. Returns `{ orderId, status, filledQuantity, remainingQuantity, trades }`

**`DELETE /api/v1/order/:orderId`**:
1. `preHandler`: auth only (no rate limit on cancels)
2. Circuit breaker wraps `engineClient.cancelOrder()`
3. Returns `{ orderId, status }`

##### Market Routes — [market.ts](file:///d:/Coding/Google%20Trading/gateway/src/routes/market.ts)

**`GET /api/v1/depth?symbol=BTC_USDT&levels=20`** — Calls `engineClient.getDepth()`
**`GET /api/v1/trades?symbol=BTC_USDT&limit=50`** — Queries PostgreSQL directly
**`GET /api/v1/ticker?symbol=BTC_USDT`** — Latest trade from PostgreSQL

> **Gateway queries PostgreSQL directly** for historical trades and ticker. This is the CQRS read path — hot data comes from the engine, historical data from the database.

##### User Routes — [user.ts](file:///d:/Coding/Google%20Trading/gateway/src/routes/user.ts)

**`POST /api/v1/user`** — Create user in PostgreSQL
**`GET /api/v1/user/:id/balances`** — Query balances from PostgreSQL
**`POST /api/v1/user/:id/deposit`** — Upsert balance using `INSERT ... ON CONFLICT DO UPDATE`

> **Balances are in PostgreSQL** (not Redis). The deposit uses an atomic `ON CONFLICT` clause — if the (user_id, asset) pair exists, it adds to the existing `available` balance. No race conditions.

---

### 5.3 DB-Filler (Kafka Consumer)

> A background worker that persists trade fills from Kafka to PostgreSQL with retry logic and Dead Letter Queue.

#### Architecture

```
Kafka "trade-events" topic
        │
        ▼
┌──────────────────────────┐
│      DB-Filler           │
│  Consumer group:         │
│  "db-filler-group"       │
│  fromBeginning: true     │
├──────────────────────────┤
│  Parse JSON trade        │
│  Retry: 3 attempts       │
│  On failure → DLQ        │
└────────────┬─────────────┘
             │ BEGIN
             │ 1. Update buyer balances (- quote, + base)
             │ 2. Update seller balances (- base, + quote)
             │ 3. INSERT trade (ON CONFLICT DO NOTHING)
             │ COMMIT
             ▼
┌──────────────────────────┐
│      PostgreSQL          │
│  trades + balances       │
└──────────────────────────┘
```

#### Entry Point — [index.ts](file:///d:/Coding/Google%20Trading/db-filler/src/index.ts)

1. **Retry database connection** up to 10 times with 3s delay (handles Postgres startup lag)
2. **Run migrations** ([001_init.sql](file:///d:/Coding/Google%20Trading/db-filler/src/db/migrations/001_init.sql)) — creates `users`, `balances`, `trades` tables
3. Connect Kafka consumer AND producer (producer is for DLQ)
4. Subscribe to `trade-events` topic with `fromBeginning: true`
5. For each message:
   - Parse JSON → `TradeMessage`
   - **Retry up to 3 times** with 1s delay between attempts
   - After 3 failures → produce to `trade-events-dlq` (Dead Letter Queue) with error headers

#### Trade Handler — [trade-handler.ts](file:///d:/Coding/Google%20Trading/db-filler/src/handlers/trade-handler.ts)

The trade handler performs **balance settlement** in an ACID transaction:

```typescript
handleTrade(trade):
    1. Parse symbol: "BTC_USDT" → base="BTC", quote="USDT"
    2. Calculate cost = price × quantity
    3. BEGIN TRANSACTION
    4. Update BUYER balances:
       - Debit quote asset (USDT): available -= cost
       - Credit base asset (BTC):  available += quantity
    5. Update SELLER balances:
       - Debit base asset (BTC):   available -= quantity
       - Credit quote asset (USDT): available += cost
    6. INSERT trade record (ON CONFLICT trade_id DO NOTHING — idempotent)
    7. COMMIT
    // On error: ROLLBACK + throw (triggers retry logic)
```

> **Balance updates use UPSERT**: `INSERT INTO balances ... ON CONFLICT (user_id, asset) DO UPDATE SET available = balances.available + EXCLUDED.available`. This atomically creates the balance row if it doesn't exist, or increments it if it does.

> **Trade INSERT is idempotent**: `ON CONFLICT (trade_id) DO NOTHING`. If the same trade is processed twice (e.g., after a consumer restart), it's silently ignored. Combined with the retry/DLQ pattern, this ensures exactly-once semantics at the database level.

#### Dead Letter Queue (DLQ) Pattern

```
Normal flow:     trade-events → handleTrade() → PostgreSQL ✓
Retry flow:      trade-events → handleTrade() FAIL → retry (×3) → handleTrade() → PostgreSQL ✓
DLQ flow:        trade-events → handleTrade() FAIL → retry (×3) FAIL → trade-events-dlq
```

The DLQ message includes headers: `error` (error message) and `retry_count` (3). Operators can manually inspect and reprocess DLQ messages.

---

### 5.4 WS-Relay (WebSocket Server)

> A horizontally-scalable WebSocket fanout server using Redis pattern subscriptions.

#### Key Design: Pattern Subscription

```typescript
// Subscribes to ALL depth and trade channels at once
redisSub.psubscribe('depth:*', 'trade:*');

// Receives messages on pattern match
redisSub.on('pmessage', (pattern, channel, message) => {
    manager.broadcast(channel, message);
});
```

> **`psubscribe` vs `subscribe`**: Regular `subscribe` requires subscribing to each exact channel name. `psubscribe('depth:*')` subscribes to ALL channels matching the pattern — `depth:BTC_USDT`, `depth:ETH_USDT`, etc. This means the WS-Relay **doesn't need to know which symbols exist** — it automatically receives updates for any symbol.

#### Subscription Manager — [subscription-manager.ts](file:///d:/Coding/Google%20Trading/ws-relay/src/subscription-manager.ts)

Single-direction map (simpler than bidirectional):
```
subscriptions: Map<channel, Set<WebSocket>>
```

- `subscribe(ws, channel)` — add to set
- `unsubscribe(ws, channel)` — remove from set
- `unsubscribeAll(ws)` — iterate all channels, remove ws (called on disconnect)
- `broadcast(channel, message)` — get set, send to all OPEN sockets

The `broadcast` method JSON-wraps the message: `{ channel, data: JSON.parse(message) }`.

#### Client Protocol

```json
// Client → Relay
{ "action": "subscribe", "channel": "depth:BTC_USDT" }
{ "action": "subscribe", "channel": "trade:BTC_USDT" }
{ "action": "unsubscribe", "channel": "depth:BTC_USDT" }

// Relay → Client
{ "channel": "depth:BTC_USDT", "data": { "bids": [...], "asks": [...] } }
{ "channel": "trade:BTC_USDT", "data": { "price": "65432.50", ... } }
```

---

### 5.5 Frontend (Next.js)

> A professional trading dashboard built with Next.js 14, React 18, TailwindCSS, and TradingView Lightweight Charts.

#### Component Architecture

```
Home (page.tsx)
├── Header
│   ├── "Q" Logo with gradient
│   ├── "QUANTUMTRADE" branding
│   ├── Engine status (Matching: ONLINE)
│   ├── WS-Relay status (connected/offline with pulse animation)
│   ├── Mock Deposit button (lucide-react Wallet icon)
│   └── Cpu + Network icons (lucide-react)
├── Main Grid (12-column)
│   ├── Left (col-span-8)
│   │   ├── PriceChart — TradingView Lightweight Charts (candlestick)
│   │   └── DepthChart — SVG cumulative depth polygons
│   ├── Middle (col-span-2)
│   │   └── OrderBook — Bid/ask levels with volume bars + spread + current price
│   └── Right (col-span-2)
│       ├── OrderForm — Buy/Sell with Limit/Market, balance display
│       └── TradeHistory — Recent trades with color-coded prices
└── WebSocket Hook (useWebSocket) — auto-reconnect, subscribe/unsubscribe
```

#### Design System — [globals.css](file:///d:/Coding/Google%20Trading/frontend/src/app/globals.css)

CSS custom properties define the color palette (Binance-inspired dark theme):

| Variable | Value | Usage |
|----------|-------|-------|
| `--background` | `#0B0E11` | Page background |
| `--foreground` | `#EAECEF` | Text color |
| `--border` | `#2B3139` | Card borders, dividers |
| `--card` | `#181A20` | Card backgrounds |
| `--primary` | `#F0B90B` | Brand color (Binance yellow) |
| `--success` | `#0ECB81` | Buy/bid green |
| `--danger` | `#F6465D` | Sell/ask red |

TailwindCSS maps these to utility classes via [tailwind.config.ts](file:///d:/Coding/Google%20Trading/frontend/tailwind.config.ts):
```typescript
colors: {
    background: 'var(--background)',
    foreground: 'var(--foreground)',
    // ... etc
}
```

#### Key Components

##### [PriceChart.tsx](file:///d:/Coding/Google%20Trading/frontend/src/components/PriceChart.tsx) — TradingView Candlestick

- Uses `lightweight-charts` library by TradingView
- Groups trades into **1-minute candlesticks** (OHLC)
- Color scheme: Green up (#0ecb81), Red down (#f6465d)
- Grid lines with semi-transparent gray
- Responsive resize handling

##### [DepthChart.tsx](file:///d:/Coding/Google%20Trading/frontend/src/components/DepthChart.tsx) — SVG Market Depth

- Calculates **cumulative volume** for bids and asks
- Renders as SVG `<polygon>` elements
- Green fill (bids) with stroke, Red fill (asks) with stroke
- Dynamic scaling based on max cumulative volume and price range

##### [OrderBook.tsx](file:///d:/Coding/Google%20Trading/frontend/src/components/OrderBook.tsx) — Live Order Book

- Top 10 asks (reversed so lowest ask is nearest to center)
- Current price display in the middle (green, bold)
- Top 10 bids below
- Volume bars as background `div` with proportional width
- **3-column layout**: Price, Size (BTC), Total (USDT value)
- Hover effects with `hover:bg-white/5` transition

##### [OrderForm.tsx](file:///d:/Coding/Google%20Trading/frontend/src/components/OrderForm.tsx) — Trade Entry

- Buy/Sell toggle (green/red) with full-width buttons
- Limit/Market segmented control
- Available balance display (auto-switches between base/quote based on side)
- Success/error message display after submission
- Loading state with disabled button

##### [useWebSocket.ts](file:///d:/Coding/Google%20Trading/frontend/src/hooks/useWebSocket.ts) — WebSocket Hook

- Connects to WS-Relay at `NEXT_PUBLIC_WS_URL`
- Takes `onMessage(channel, data)` callback
- **Auto-reconnects** on disconnect after 3 seconds
- Exposes `{ connected, subscribe, unsubscribe }`
- `subscribe` retries with 500ms delay if socket not yet open

##### [api.ts](file:///d:/Coding/Google%20Trading/frontend/src/lib/api.ts) — REST Client

```typescript
submitOrder({ symbol, side, type, price?, quantity })  // POST /api/v1/order
cancelOrder(orderId, symbol)                           // DELETE /api/v1/order/:id
getBalances(userId)                                    // GET /api/v1/user/:id/balances
deposit(userId, asset, amount)                         // POST /api/v1/user/:id/deposit
getHistoricalTrades(symbol, limit)                     // GET /api/v1/trades
getTicker(symbol)                                      // GET /api/v1/ticker
```

#### Real-Time Data Flow in Frontend

```
                      ┌─── useWebSocket() ──────────────────────┐
                      │                                          │
On mount:             │  subscribe("depth:BTC_USDT")             │
                      │  subscribe("trade:BTC_USDT")             │
                      │                                          │
On depth message:     │  → updateOrderBook(bids, asks)           │
                      │    → re-renders OrderBook + DepthChart   │
                      │                                          │
On trade message:     │  → setTickerPrice(data.price)            │
                      │  → prepend to trades list (max 100)      │
                      │  → re-renders PriceChart + TradeHistory  │
                      │  → loadUserData() (refresh balances)     │
                      └──────────────────────────────────────────┘
```

---

## 6. Protocol Buffers (gRPC Contract)

The engine API is defined in [quantumtrade.proto](file:///d:/Coding/Google%20Trading/proto/quantumtrade.proto):

```protobuf
service MatchingEngine {
    rpc SubmitOrder (SubmitOrderRequest) returns (OrderResponse);
    rpc CancelOrder (CancelOrderRequest) returns (OrderResponse);
    rpc GetDepth    (DepthRequest)        returns (DepthResponse);
}
```

### Enums

| Enum | Values | Notes |
|------|--------|-------|
| `OrderSide` | BID=0, ASK=1 | |
| `OrderType` | LIMIT=0, MARKET=1 | |
| `OrderStatus` | REJECTED=0, NEW=1, PARTIALLY_FILLED=2, FILLED=3, CANCELLED=4 | Rich status model |

### Messages

| Message | Key Fields | Notes |
|---------|-----------|-------|
| `SubmitOrderRequest` | request_id (uuid), user_id, symbol, side, type, **price (string)**, **quantity (string)**, timestamp | Prices as strings to preserve precision |
| `CancelOrderRequest` | request_id, user_id, symbol, order_id, timestamp | |
| `OrderResponse` | order_id, status, filled_quantity, remaining_quantity, trades[], error_message | Unified response for submit + cancel |
| `DepthRequest` | symbol, levels (int32) | |
| `DepthResponse` | symbol, bids[], asks[] (DepthLevel), timestamp | |
| `TradeEvent` | trade_id, symbol, price, quantity, is_buyer_maker, timestamp, buyer/seller order/user IDs | Full trade attribution |
| `DepthLevel` | price (string), quantity (string) | |

> **Prices and quantities are `string` in proto, not `double`**. This preserves decimal precision across the gRPC boundary. The C++ side converts to/from fixed-point int64. The TypeScript side passes them as-is.

---

## 7. End-to-End Data Flow

### 7.1 Order Placement — Complete Sequence

```mermaid
sequenceDiagram
    participant U as Frontend
    participant GW as Gateway :8080
    participant RL as Rate Limiter (Redis Lua)
    participant CB as Circuit Breaker
    participant ENG as Engine :50051
    participant OB as OrderBook (C++)
    participant KO as Kafka order-events
    participant KT as Kafka trade-events
    participant RD as Redis Pub/Sub
    participant WS as WS-Relay :9000
    participant DB as DB-Filler → PostgreSQL

    U->>GW: POST /api/v1/order { BUY, LIMIT, "65000.00", "0.5" }
    GW->>RL: Token bucket check (Lua script, keyed by IP)
    RL-->>GW: allowed ✓ (token consumed)
    GW->>GW: Auth middleware (extract user or default id:1)
    GW->>CB: breaker.call(() => engineClient.submitOrder(...))
    CB->>ENG: gRPC SubmitOrder (protobuf)
    ENG->>ENG: stringToFixed("65000.00") → 6500000000000
    ENG->>ENG: Idempotency check (timestamp > last_sequence_[user_id])
    ENG->>OB: unique_lock(mutex) → add_order(...)
    OB->>OB: Allocate Order from pool → match against opposite side
    Note over OB: Price-time priority: best price first, FIFO within level
    OB-->>ENG: vector<MatchTrade> + assigned_id
    ENG->>KO: produce(order_id, protobuf_bytes) → WAL
    loop For each trade
        ENG->>KT: produce(symbol, trade_json) → trade topic
        ENG->>RD: PUBLISH trade:BTC_USDT {trade_json}
    end
    ENG->>ENG: get_depth(symbol, 20) → shared_lock
    ENG->>RD: PUBLISH depth:BTC_USDT {depth_json}
    ENG->>ENG: Metrics: record_order + record_latency
    ENG-->>GW: OrderResponse { order_id, FILLED, filled_qty, trades[] }
    GW-->>U: JSON response

    Note over RD,WS: Async real-time path
    RD->>WS: pmessage on "trade:BTC_USDT"
    WS->>U: WebSocket { channel: "trade:BTC_USDT", data: {...} }
    RD->>WS: pmessage on "depth:BTC_USDT"
    WS->>U: WebSocket { channel: "depth:BTC_USDT", data: {bids:[], asks:[]} }

    Note over KT,DB: Async persistence path
    KT->>DB: consume trade-events JSON
    DB->>DB: BEGIN → update buyer/seller balances → INSERT trade → COMMIT
```

### 7.2 Order Cancellation

```
Frontend → DELETE /api/v1/order/:orderId?symbol=BTC_USDT
         → Gateway auth middleware
         → Circuit Breaker → gRPC CancelOrder
         → Engine: unique_lock(mutex)
           → OrderBook::cancel_order(order_id)
             → order_map_.find(order_id) → O(1)
             → Limit::remove_order() → O(1) unlink
             → remove_empty_limit() if count == 0
             → order_pool_.deallocate(order) → O(1)
           → Produce cancel event to order-events WAL
           → PUBLISH updated depth to Redis
         → Response: { orderId, status: CANCELLED }
```

### 7.3 Real-Time Update Path

```
Engine (after order/cancel)
  │
  ├── PUBLISH "trade:{symbol}" {trade JSON}  ──► Redis ──► WS-Relay ──► All subscribed frontends
  │
  └── PUBLISH "depth:{symbol}" {depth JSON}  ──► Redis ──► WS-Relay ──► All subscribed frontends
```

### 7.4 WAL Replay on Restart

```
Engine Start
  │
  ├── 1. Create Kafka consumer (unique temp group ID)
  │      Assign partition 0 at OFFSET_BEGINNING
  │
  ├── 2. Consume from "order-events" topic
  │      │
  │      ├── Deserialize protobuf: SubmitOrderRequest
  │      ├── Convert string prices → fixed-point
  │      └── engine.submit_order(..., recovery_mode=true)
  │           → Matching runs normally
  │           → Idempotency check SKIPPED
  │           → No Kafka/Redis side-effects
  │
  ├── 3. On 1s timeout (no more messages) → done
  │
  └── 4. Print "[RECOVERY] WAL replay finished. Replayed N events."
         → Start gRPC server → accept new orders
```

> **This replay is COMPLETE**: Since it replays the original order requests (not just fills), the orderbook is reconstructed with all resting orders intact. This is superior to fill-only replay.

---

## 8. Data Structures & Algorithms

### Internal Memory Layout

```
MatchingEngineCore
├── books_: unordered_map<string, unique_ptr<OrderBook>>
│   ├── "BTC_USDT" → OrderBook
│   │   ├── bids_: map<Price, Limit*, greater<>>
│   │   │   ├── [6500000000000] → Limit* ──► head→O1→O2→O3→tail (vol=350000000, cnt=3)
│   │   │   ├── [6499500000000] → Limit* ──► head→O4→tail (vol=100000000, cnt=1)
│   │   │   └── [6499000000000] → Limit* ──► head→O5→O6→tail (vol=230000000, cnt=2)
│   │   │
│   │   ├── asks_: map<Price, Limit*, less<>>
│   │   │   ├── [6500500000000] → Limit* ──► head→O7→tail (vol=200000000, cnt=1)
│   │   │   ├── [6501000000000] → Limit* ──► head→O8→O9→tail (vol=450000000, cnt=2)
│   │   │   └── [6501500000000] → Limit* ──► head→O10→tail (vol=50000000, cnt=1)
│   │   │
│   │   ├── order_map_: unordered_map<OrderId, Order*>
│   │   │   { 1→O1*, 2→O2*, ..., 10→O10* }
│   │   │
│   │   ├── order_pool_: MemoryPool<Order>(100000)
│   │   │   pool_[100000 slots], free_list_[99990 available]
│   │   │
│   │   └── limit_pool_: MemoryPool<Limit>(10000)
│   │       pool_[10000 slots], free_list_[9994 available]
│   │
│   └── "ETH_USDT" → OrderBook { ... }
│
├── mutex_: shared_mutex (reader-writer lock)
└── last_sequence_: unordered_map<UserId, uint64_t> (idempotency)
```

### Complexity Analysis

| Operation | Time Complexity | Space | Notes |
|-----------|----------------|-------|-------|
| Place order (no match) | O(log n) | O(1) | `std::map::insert` for new limit level, or O(1) if level exists |
| Place order (k fills) | O(log n + k) | O(k) | Navigate to best level + traverse k orders |
| Market order (sweeps) | O(n) worst case | O(n) | Fills all levels in worst case |
| Cancel order | O(log n) | O(1) | Hash lookup O(1) + map find O(log n) for limit cleanup |
| Get best bid/ask | O(1) | O(1) | `map.begin()` |
| Snapshot (d levels) | O(d) | O(d) | Walk d levels |
| Memory allocation | O(1) | O(1) | Free list pop |
| Memory deallocation | O(1) | O(1) | Free list push |

---

## 9. Design Patterns Used

| Pattern | Where | Why |
|---------|-------|-----|
| **Event Sourcing** | Kafka WAL: order-events → Engine replay | Engine state derived from replaying order events. Full crash recovery including resting orders. |
| **CQRS** | Write: Engine gRPC. Read: Engine depth + PostgreSQL trades | Hot reads (depth) from engine, historical reads from database. |
| **Circuit Breaker** | Gateway → Engine gRPC calls | 5 failures → open → fail fast for 10s → half-open probe. Prevents cascading failures. |
| **Token Bucket** | Redis Lua rate limiter | Smooth rate limiting with burst allowance. Atomic via Lua. |
| **Pub/Sub Fanout** | Redis `psubscribe` → WS-Relay broadcast | Decouples engine from clients. Pattern matching handles any symbol. |
| **Dead Letter Queue** | DB-Filler: trade-events → 3 retries → trade-events-dlq | Failed messages preserved for manual inspection. No data loss. |
| **Idempotency** | Engine: `last_sequence_` per-user timestamp check | Prevents duplicate order execution on gRPC retries. |
| **Singleton** | `Metrics::instance()` | Single metrics exporter per engine process. |
| **Object Pool** | `MemoryPool<Order>` + `MemoryPool<Limit>` | Eliminates malloc/free in hot path. O(1) allocation. |
| **Intrusive Data Structure** | `Order` with `prev`/`next` pointers | Zero overhead linked list — no separate node allocation. |
| **Write-Ahead Log** | Kafka `order-events` topic | Orders logged before acknowledgment. Enables complete state recovery. |
| **Fixed-Point Arithmetic** | `int64_t × 10⁸` | Eliminates floating-point precision issues in financial calculations. |
| **Middleware Pipeline** | Fastify preHandler: rate limit → auth → handler | Composable request processing. |
| **UPSERT (Merge)** | PostgreSQL `ON CONFLICT DO UPDATE` for balances | Atomic insert-or-update without race conditions. |

---

## 10. Resilience & Fault Tolerance

### Failure Impact Matrix

| Service Down | Impact | Recovery | Data Loss? |
|-------------|--------|----------|------------|
| **Engine crashes** | Circuit breaker opens → orders rejected. WS-Relay serves last depth. | WAL replay from `order-events` reconstructs FULL orderbook including resting orders. Circuit breaker → HALF_OPEN → CLOSED. | **None** — WAL has all orders |
| **Gateway crashes** | Frontend gets HTTP errors. Orders blocked. | Docker restarts. **Stateless** — no state to recover. | None |
| **Kafka down** | Engine can't produce (logs error). DB-Filler pauses. WAL writes fail. | Kafka recovers → producer buffers flush. Consumer resumes from last offset. | Possible — orders during outage not WAL'd |
| **Redis down** | Rate limiting fails (passes all). Live updates stop. | On recovery: engine publishes on next order. Rate limit counters reset. | None (transient data) |
| **PostgreSQL down** | DB-Filler rollbacks. Balances/trades unavailable. Gateway market routes fail. | DB-Filler resumes from Kafka offset. All missed trades processed. | None — Kafka retains |
| **WS-Relay crashes** | Frontends disconnect. No live updates. | Frontend auto-reconnects in 3s. New relay `psubscribe`s to Redis. | None |
| **DB-Filler crashes** | Trades accumulate in Kafka. Balances stale. | Resumes from last committed offset. Retry + DLQ for failures. | None |

### Durability Guarantees

1. **Every order is WAL'd**: Before the gRPC response returns, the order is produced to `order-events` Kafka topic.
2. **Every trade is persisted**: Trades go through Kafka → DB-Filler → PostgreSQL with retry + DLQ.
3. **Idempotent persistence**: `ON CONFLICT (trade_id) DO NOTHING` prevents duplicates on replay.
4. **Complete state recovery**: WAL replays original orders (not just fills), reconstructing resting orders too.

---

## 11. Observability & Monitoring

### Prometheus Metrics (Engine)

| Metric | Type | Labels | Description |
|--------|------|--------|-------------|
| `quantumtrade_orders_total` | Counter | `symbol`, `side`, `type` | Orders by symbol/side/type |
| `quantumtrade_order_matching_latency_us` | Histogram | — | Matching latency with buckets: 1, 2.5, 5, 7.5, 10, 15, 20, 30, 50, 100, 250, 500, 1000 μs |
| `quantumtrade_memory_pool_objects` | Gauge | `pool`, `type` | Pool usage (orders/limits × used/capacity) |

**Derived metrics:**
- **p50 latency**: 50th percentile from histogram buckets
- **p99 latency**: 99th percentile from histogram buckets
- **Orders/sec**: `rate(quantumtrade_orders_total[1m])`
- **Pool utilization**: `used / capacity × 100%`

### Logging

| Service | Level | Format |
|---------|-------|--------|
| Engine | `[MAIN]`, `[RECOVERY]`, `[METRICS]` | Plain text with component prefix |
| Gateway | Fastify pino logger | Structured JSON |
| DB-Filler | `[DB-FILLER]`, `[TradeHandler]` | Plain text with prefix |
| WS-Relay | `[WS-RELAY]`, `[SUB-MANAGER]` | Plain text with prefix |
| Frontend | `[WS-CLIENT]` | Browser console |

---

## 12. Security

| Layer | Mechanism | Details |
|-------|-----------|---------|
| **Authentication** | JWT (jsonwebtoken) | Bearer token, dev-mode defaults to user 1 |
| **Rate Limiting** | Redis Lua token bucket | 100 tokens max, 10/sec refill, keyed by IP |
| **Idempotency** | Per-user timestamp tracking | Prevents duplicate order execution |
| **SQL Injection** | Parameterized queries (`$1`, `$2`) | All PostgreSQL queries use parameters |
| **Network Isolation** | Docker internal network | Only ports 3000, 8080, 9000 exposed externally |
| **gRPC** | Insecure credentials | Internal network only. Production: mTLS |
| **CORS** | `@fastify/cors` with `origin: true` | Allows all origins (dev). Production: restrict |

---

## 13. Scalability Considerations

### Current Architecture Capacity

| Dimension | Estimate | Bottleneck |
|-----------|----------|-----------|
| Matching throughput | 20K-200K orders/sec | Single `shared_mutex` per engine |
| Concurrent WebSocket | ~10K per relay instance | Node.js event loop |
| Database writes | ~5K trades/sec | PostgreSQL single-writer |
| Rate limit checks | ~100K/sec | Redis single-thread |

### Scaling Strategies

| Scale Target | Strategy |
|-------------|----------|
| **More symbols** | Shard engine by symbol: Engine-A handles BTC_USDT, Engine-B handles ETH_USDT. Gateway routes by symbol. |
| **More throughput** | Per-symbol mutex (instead of global). Lock-free matching with CAS. |
| **More users** | Multiple gateway instances behind load balancer. Redis Cluster for rate limiting. |
| **More WebSocket clients** | Multiple WS-Relay instances (all psubscribe same Redis). WebSocket-aware LB. |
| **More persistence** | Multiple DB-Filler instances (Kafka consumer group auto-partitions). |
| **More trades/sec to DB** | Batch INSERTs. PostgreSQL partitioning by date. |

### Horizontal Scaling Diagram

```
           Load Balancer (Nginx/HAProxy)
          ┌──────┼──────┐
          ▼      ▼      ▼
       Gateway Gateway Gateway         ← Stateless, scale freely
          │      │      │
          └──────┼──────┘
                 ▼
   ┌─────────────┼─────────────┐
   ▼             ▼             ▼
Engine(BTC)  Engine(ETH)  Engine(SOL)   ← Shard by symbol
   │             │             │
   └─────────────┼─────────────┘
                 ▼
          Redis Cluster                  ← Pattern pub/sub
          ┌──────┼──────┐
          ▼      ▼      ▼
       WS-Relay WS-Relay WS-Relay       ← Stateless, scale freely
```

---

## 14. Database Schema

### Tables

#### `users`
| Column | Type | Constraints |
|--------|------|-------------|
| `id` | SERIAL | PRIMARY KEY |
| `name` | VARCHAR(100) | NOT NULL |

#### `balances`
| Column | Type | Constraints |
|--------|------|-------------|
| `user_id` | INT | NOT NULL, composite PK |
| `asset` | VARCHAR(20) | NOT NULL, composite PK |
| `available` | NUMERIC(20,8) | NOT NULL, DEFAULT 0 |
| `locked` | NUMERIC(20,8) | NOT NULL, DEFAULT 0 |

> **`locked`** is reserved for order reservations (not currently used but designed for it). When a user places a limit buy order, the quote asset amount would move from `available` to `locked` until the order fills or is cancelled.

#### `trades`
| Column | Type | Constraints |
|--------|------|-------------|
| `trade_id` | BIGINT | PRIMARY KEY |
| `symbol` | VARCHAR(20) | NOT NULL |
| `price` | NUMERIC(20,8) | NOT NULL |
| `quantity` | NUMERIC(20,8) | NOT NULL |
| `buyer_order_id` | BIGINT | NOT NULL |
| `seller_order_id` | BIGINT | NOT NULL |
| `buyer_user_id` | BIGINT | NOT NULL |
| `seller_user_id` | BIGINT | NOT NULL |
| `is_buyer_maker` | BOOLEAN | NOT NULL |
| `executed_at` | TIMESTAMP | NOT NULL |

> **`is_buyer_maker`**: If true, the buyer's order was already resting on the book (maker) and the seller was the aggressor (taker). This determines fee structures on real exchanges (makers get lower fees for providing liquidity).

### Indexes

| Index | Columns | Use Case |
|-------|---------|----------|
| `idx_trades_symbol_executed` | `(symbol, executed_at DESC)` | Time-range trade queries per symbol |
| `idx_balances_user` | `(user_id)` | Balance lookups per user |
| Primary key on balances | `(user_id, asset)` | UPSERT target for atomic balance updates |

### Redis Data Model

| Key Pattern | Type | Purpose |
|------------|------|---------|
| `ratelimit:{ip}` | Hash (`tokens`, `last_refill`) | Token bucket state with 60s TTL |
| `depth:{symbol}` | Pub/Sub channel | Live orderbook depth updates |
| `trade:{symbol}` | Pub/Sub channel | Individual trade events |

---

## 15. Interview Q&A (55+ Questions)

### Architecture & Design

**Q1: Why C++ for the matching engine?**
> C++ provides: (1) Deterministic memory management — no GC pauses (critical for latency consistency), (2) Custom memory pools with placement new — O(1) allocation without syscalls, (3) Fixed-point `int64_t` arithmetic — exact, faster than FPU, (4) Mature libraries (librdkafka is the Kafka reference implementation, hiredis is the Redis reference client). In HFT, even 1μs matters.

**Q2: Why polyglot instead of all one language?**
> Each language excels at different things: C++ for microsecond matching (no GC, manual memory control), TypeScript for I/O-heavy gateway/relay (excellent async ecosystem, rapid development), React/Next.js for the UI (component model, SSR). The gRPC + protobuf boundary provides a strongly-typed contract between languages. The cost is operational complexity (multiple build systems), which Docker Compose mitigates.

**Q3: Why TWO Kafka topics instead of one?**
> `order-events` stores serialized protobuf of the original `SubmitOrderRequest` — used for WAL replay to reconstruct the FULL orderbook state including resting orders. `trade-events` stores JSON trade data — consumed by DB-Filler for persistence and balance settlement. Different consumers need different formats and different data.

**Q4: Why fixed-point arithmetic (int64 × 10⁸)?**
> `double` has ~15 digits of precision. `0.1 + 0.2 = 0.30000000000000004` is unacceptable for financial calculations. `int64_t` arithmetic is exact, deterministic across platforms, and uses the faster integer ALU. 10⁸ scaling supports 8 decimal places (1 satoshi for Bitcoin). This is what every production exchange does.

**Q5: Explain the CQRS pattern in your system.**
> **Command path**: Frontend → REST → Gateway → gRPC → Engine → OrderBook mutation → Kafka WAL. **Query path**: Depth snapshots come directly from the engine (hot path). Historical trades and ticker come from PostgreSQL (cold path). User balances come from PostgreSQL. Live updates push via Redis Pub/Sub → WS-Relay. The command and query paths are completely separate with different data stores optimized for each.

**Q6: Why Fastify over Express?**
> Fastify benchmarks 2-3x faster than Express. It uses a radix tree for routing (vs regex), provides schema validation, and has a clean plugin system. The `preHandler` hook pattern makes middleware composition explicit — rate limiter and auth run before the route handler with clear ordering.

---

### Matching Engine

**Q7: Explain price-time priority matching.**
> Two levels of priority: (1) **Price priority**: Best-priced order matches first — highest bid or lowest ask. Implemented via `std::map` with `greater<>` for bids (descending) and `less<>` for asks (ascending). `begin()` always gives the best price. (2) **Time priority**: At the same price, FIFO — oldest order matches first. Implemented via the intrusive doubly-linked list: orders appended to tail, matched from head.

**Q8: Why two memory pools (Order + Limit)?**
> Orders and Limits have different characteristics: Orders are 80+ bytes, created/destroyed per user action (high churn). Limits are ~40 bytes, created/destroyed when price levels appear/disappear (lower churn). Separate pools prevent cross-type fragmentation. The Limit pool is 10× smaller (10K vs 100K) because there are far fewer distinct price levels than individual orders.

**Q9: What happens when a market order hits an empty book?**
> The matching loop iterates over the opposite side. With no levels, the loop body never executes. The market order ends with `remaining > 0` but since `type == MARKET`, it is NOT placed on the book — it's deallocated back to the pool and discarded. This matches exchange behavior where unfilled market orders are cancelled.

**Q10: How does the `shared_mutex` improve performance?**
> Without it (plain `mutex`): every `GetDepth` call blocks all other operations. With `shared_mutex`: multiple `GetDepth` calls use `shared_lock` and proceed concurrently. Only `submit_order` and `cancel_order` use `unique_lock` (exclusive). Since depth queries are far more frequent than order submissions, this significantly reduces lock contention.

**Q11: Explain the idempotency mechanism.**
> Each user has a `last_sequence_` timestamp. If a `submit_order` arrives with `timestamp <= last_sequence_[user_id]`, it's treated as a duplicate and returns `assigned_id = 0` (REJECTED). This handles gRPC retries — the gateway might retry on timeout, but the engine won't execute the same order twice. During WAL replay (`recovery_mode = true`), this check is skipped because we're deliberately replaying old events.

**Q12: How are fills tracked differently for maker vs taker?**
> The `MatchTrade` struct has `taker_is_buy` (bool), `taker_order_id`/`taker_user_id`, and `maker_order_id`/`maker_user_id`. The taker is always the incoming (aggressive) order. The maker is the resting order already on the book. In the gRPC service, these are mapped to `buyer_order_id`/`seller_order_id` based on `taker_is_buy`. This attribution is essential for fee calculation (makers get lower fees on real exchanges).

**Q13: Why does the orderbook store `Limit*` (pointers) in the map?**
> The `std::map` rebalances its red-black tree during insertions/deletions, which can move nodes around. If we stored `Limit` by value, the addresses would change on rebalance, invalidating pointers. By storing `Limit*` (pointing to pool-allocated objects), the Limit objects stay at stable addresses regardless of map operations.

---

### Kafka & Event Streaming

**Q14: Why replay order-events instead of trade-events?**
> Replaying trades only reconstructs executed trades — you lose all **unfilled resting orders** on the book. Replaying the original `SubmitOrderRequest` from `order-events` re-executes the matching algorithm, which: (1) re-creates fills exactly as before, AND (2) places unfilled limit orders back on the book. This gives complete state reconstruction — the orderbook after replay is identical to before the crash.

**Q15: Why a unique temp group.id for each replay?**
> Kafka tracks consumer group offsets. If we used a fixed group.id (e.g., "engine-replay"), the second restart would resume from where the first replay left off — missing earlier events. The temp group.id (hashed with current timestamp) ensures every replay starts fresh from OFFSET_BEGINNING.

**Q16: What happens if the DB-Filler processes the same trade twice?**
> The trade INSERT uses `ON CONFLICT (trade_id) DO NOTHING`. If `trade_id = 42` already exists, the duplicate is silently ignored. The balance updates use `ON CONFLICT (user_id, asset) DO UPDATE SET available = available + amount` — but this IS NOT idempotent for duplicates (would double-credit). In a production system, you'd also check trade_id before updating balances or use a processed_events table.

**Q17: Explain the Dead Letter Queue pattern.**
> If `handleTrade()` fails 3 times (e.g., PostgreSQL is down, data is corrupted), the message is produced to `trade-events-dlq` with headers containing the error message and retry count. This: (1) Prevents the consumer from being stuck on a poison message, (2) Preserves the failed message for manual inspection, (3) Allows the consumer to continue processing subsequent messages.

**Q18: Why `linger.ms=5` and `batch.num.messages=1000`?**
> Trade-off between latency and throughput. `linger.ms=5` means the producer waits max 5ms to batch messages — keeps latency low. `batch.num.messages=1000` caps batch size — prevents memory bloat during bursts. Default Kafka settings (16ms linger) would add unnecessary latency. HFT systems use even lower values (1ms).

---

### Gateway & Middleware

**Q19: Explain the token bucket rate limiter vs alternatives.**
> **Fixed window** (100/min): Allows 200 requests in 2 seconds at window boundary. **Sliding window**: Better but complex, requires storing individual timestamps. **Token bucket**: Tokens refill continuously (10/sec), max bucket size (100). Allows controlled bursts (up to 100 tokens) while enforcing sustained rate (10/sec). Smooth, fair, and simple to implement atomically in Redis Lua.

**Q20: Why is the Lua script atomic?**
> Redis is single-threaded — it processes one command at a time. Lua scripts execute as a single atomic unit. Without Lua, the sequence GET → check → INCR → EXPIRE has race conditions between commands. With Lua, no other client can interleave between the check and the decrement. Redis guarantees this by design.

**Q21: Why does the gateway query PostgreSQL directly for trades?**
> The engine's `GetDepth` only returns the current orderbook state — it doesn't store historical trades. Trade history lives in PostgreSQL (written by DB-Filler). The gateway connects to PostgreSQL directly for these read queries rather than adding a "get historical trades" RPC to the engine, which would couple the engine to the database. This is clean CQRS: the engine handles commands, the database handles queries.

**Q22: How does the circuit breaker interact with rate limiting?**
> They're independent middlewares in the preHandler pipeline. Rate limiter runs first (checks Redis) — if rate exceeded, 429 is returned immediately without touching the circuit breaker. If rate is OK, the route handler calls the engine through the circuit breaker. If the engine is down, the circuit breaker throws an error. The rate limiter doesn't know about circuit breaker state and vice versa. This is correct: rate limiting protects the gateway, circuit breaking protects against a failing engine.

---

### WebSocket & Real-Time

**Q23: Why `psubscribe` instead of `subscribe`?**
> `subscribe('depth:BTC_USDT')` only receives messages for that exact channel. If a new symbol is added, the relay must be updated. `psubscribe('depth:*', 'trade:*')` receives messages for ANY symbol matching the pattern — `depth:BTC_USDT`, `depth:ETH_USDT`, `depth:SOL_USDT`, etc. The relay is **symbol-agnostic** — it works with any number of symbols without code changes.

**Q24: How does horizontal WS-Relay scaling work?**
> Multiple relay instances all run `psubscribe('depth:*', 'trade:*')` on the same Redis. Redis broadcasts to ALL subscribers. Each relay instance handles its own set of WebSocket clients. No coordination needed between relays. Adding more relays = more client capacity. Load balancer distributes WebSocket connections across relays.

**Q25: How does the frontend handle reconnection?**
> `useWebSocket` hook detects `onclose` and calls `setTimeout(connect, 3000)` — reconnects after 3 seconds. On new connection, `onopen` sets `connected = true`. The parent component re-runs `useEffect` and calls `subscribe()` for the channels again. The subscribe function itself retries with 500ms delay if the socket isn't OPEN yet (handles race condition between connect and subscribe).

---

### Frontend

**Q26: Why TradingView Lightweight Charts instead of Canvas/SVG?**
> Lightweight Charts is a professional financial charting library used by TradingView itself. It provides: candlestick rendering with OHLC, automatic time axis formatting, zoom/scroll interaction, responsive resizing, and high-performance WebGL rendering. Building this from scratch in Canvas would take weeks and produce an inferior result.

**Q27: How are trades aggregated into candlesticks?**
> Trades are grouped by 1-minute intervals: `Math.floor(date.getTime() / 60000) * 60`. For each minute, the first trade price = open, max price = high, min price = low, last trade price = close. The resulting OHLC data is sorted by time and fed to `candleSeries.setData()`.

**Q28: Why are depth chart bids and asks rendered as separate SVG polygons?**
> Cumulative depth is calculated separately for each side. Bids accumulate from the best bid outward (price decreasing). Asks accumulate from the best ask outward (price increasing). Two separate polygons with different fill colors (green for bids, red for asks) create the classic "mountain" depth visualization.

---

### Database & Persistence

**Q29: Why `NUMERIC(20,8)` for prices in PostgreSQL?**
> `NUMERIC(20,8)` stores exact decimal values with up to 20 total digits and 8 decimal places. This matches the engine's fixed-point precision (10⁸ = 8 decimal places). Unlike `DOUBLE PRECISION` (which is IEEE 754 float), `NUMERIC` is exact — `0.1 + 0.2 = 0.3`, not `0.30000000000000004`. Essential for financial data integrity.

**Q30: Why `ON CONFLICT (user_id, asset) DO UPDATE` for balances?**
> The UPSERT pattern handles two cases atomically: (1) First deposit for this user+asset: INSERT creates the row. (2) Subsequent deposits: UPDATE adds to existing `available` balance. No race condition — PostgreSQL handles the conflict resolution within a single operation. No separate "check if exists" query needed.

**Q31: Why the `locked` column in balances?**
> Designed for **order reservation**: When a user places a limit buy order for 1 BTC at $65,000, $65,000 USDT should move from `available` to `locked`. If the order fills, `locked` decreases and the seller's `available` increases. If cancelled, `locked` moves back to `available`. Currently unused but the schema supports it.

---

### Infrastructure

**Q32: Why Alpine-based Docker images for the engine?**
> Alpine Linux images are ~5MB vs Ubuntu's ~30MB. The engine's multi-stage build compiles with full dev libraries in the builder stage, then copies only the binary + runtime shared libraries to Alpine. Final image is small, fast to pull, and has a reduced attack surface.

**Q33: Why build prometheus-cpp from source in the Dockerfile?**
> `prometheus-cpp` isn't available as an Alpine package. The Dockerfile clones the GitHub repo, builds with CMake (PULL mode only, no compression — minimal build), and installs. The shared libraries are then copied to the runtime image. This adds build time but avoids vendoring binaries.

**Q34: How does the detached poll thread work?**
> librdkafka's `produce()` is non-blocking — it queues messages in an internal buffer. `poll(0)` triggers delivery report callbacks (confirming messages were sent or failed). Without polling, the internal queue grows unbounded and delivery reports are never processed. The detached thread calls `poll()` every 5ms for both producers, ensuring timely delivery and error handling.

---

### Advanced Design Questions

**Q35: What's the difference between event sourcing with orders vs trades?**
> **Order-based WAL** (what we do): Replay `SubmitOrderRequest` → re-execute matching → reconstruct full orderbook with all resting orders. Pros: complete state recovery. Cons: replay is slower (re-matching). **Trade-based WAL**: Replay fills → know what traded but NOT what's resting. Pros: simpler. Cons: incomplete — unfilled limit orders are lost on restart.

**Q36: How would you implement order book persistence for instant recovery?**
> Periodic snapshots: Every N orders, serialize the full orderbook (all resting orders, all limit levels) to Redis or disk. On restart: load snapshot + replay only events after the snapshot's sequence number. This reduces replay time from "all events since beginning" to "events since last snapshot" — essential at scale.

**Q37: Could you replace Kafka with Redis Streams?**
> Yes, for this scale. Redis Streams provide: append-only log, consumer groups, offset tracking, replay from any position. Advantages: simpler infra (no Zookeeper), sub-ms latency. Disadvantages: Redis Streams don't scale as well for high throughput, losing Redis loses the WAL (unless configured with AOF persistence). For >100K msgs/sec, Kafka is more appropriate.

**Q38: How would you add stop-loss orders?**
> Add `OrderType::STOP_LIMIT` with a `stop_price` field. Maintain a sorted `stop_orders_` map. After each trade, check if the last trade price crossed any stop prices. If so, convert the stop order into a regular limit order and add it to the book. The `Limit::pop_front()` method (already exists) would be useful for processing triggered stops in FIFO order.

**Q39: Why not lock-free data structures?**
> Lock-free orderbooks using CAS (Compare-And-Swap) on atomic pointers are extremely complex: partial fills modify multiple data structures atomically (order remaining, limit volume, order map, possibly price level removal). A single mutex is simple, correct, and sufficient for the scale. The better optimization is per-symbol sharding (one mutex per symbol), not lock-free.

**Q40: How does backpressure work across the pipeline?**
> Multiple layers: (1) **Gateway**: token bucket rate limiter caps request rate per IP. (2) **Engine→Kafka**: librdkafka's internal buffer (100K messages) absorbs bursts. If full, `produce()` returns error. (3) **Circuit breaker**: stops sending to a failing engine. (4) **DB-Filler**: consumes at its own pace — Kafka retains messages. (5) **WS-Relay**: if a WebSocket client is slow (`readyState !== OPEN`), messages are skipped (fire-and-forget).

**Q41: What consistency guarantees does the system provide?**
> (1) **Strong consistency within engine**: `shared_mutex` ensures serialized writes. Order of fills is deterministic. (2) **Durability**: Orders are WAL'd to Kafka before gRPC response returns. (3) **Eventual consistency for reads**: PostgreSQL lags behind the engine by Kafka consumer lag (typically 10-100ms). Depth queries go directly to the engine (strongly consistent). (4) **Exactly-once semantics at DB**: `ON CONFLICT (trade_id) DO NOTHING` prevents duplicate trade records.

**Q42: How would you handle multi-symbol portfolio risk checks?**
> Add a pre-trade risk check in the engine: before matching, verify the user has sufficient balance. This requires the engine to maintain per-user balance state (currently in PostgreSQL). Options: (1) Cache balances in-memory in the engine (fastest, but stale). (2) Redis balance check (sub-ms, but network hop). (3) Move balance management into the engine entirely (most correct, but increases engine complexity).

---

### Operations & Production Readiness

**Q43: What security vulnerabilities exist?**
> (1) gRPC uses insecure credentials — needs mTLS. (2) JWT secret is in env var — needs secrets manager. (3) CORS allows all origins — needs restriction. (4) Rate limiter keys by IP — behind a proxy, all clients share the same IP. (5) No input validation on order prices/quantities (could submit negative values). (6) No TLS on WebSocket (ws:// not wss://). (7) DB-Filler balance updates aren't idempotent for duplicate trades.

**Q44: How would you monitor this system in production?**
> (1) **Prometheus + Grafana**: Scrape engine `:9090/metrics`. Dashboard with order rate, p50/p95/p99 latency, pool utilization. (2) **Kafka lag monitoring**: Consumer group lag for `db-filler-group` — alerts if lag exceeds threshold. (3) **Health checks**: Gateway `/health`, PostgreSQL `pg_isready`. (4) **Log aggregation**: ELK or Loki for centralized logs. (5) **Alerting**: PagerDuty/Slack for circuit breaker open, pool exhaustion, DLQ messages, consumer lag.

**Q45: How would you deploy this to production?**
> (1) **Kubernetes**: Each service as a Deployment with HPA. Engine as StatefulSet (needs stable storage for config). (2) **Managed services**: Confluent Cloud for Kafka, ElastiCache for Redis, RDS for PostgreSQL. (3) **CI/CD**: Build Docker images → push to ECR → ArgoCD for GitOps deployment. (4) **Blue-green deployment**: For engine upgrades, spin up new engine, replay WAL, switch traffic. (5) **Canary**: Route 5% of traffic to new gateway version, monitor error rates.

---

### Comparative / Theoretical

**Q46: How does this compare to a real exchange like Binance?**
> Binance processes **millions of orders/sec** with sub-100μs latency. Key differences: (1) FPGA/ASIC-based matching (not software). (2) Kernel bypass networking (DPDK). (3) Thousands of symbols with per-symbol engine instances. (4) Complex order types (iceberg, trailing stop, OCO). (5) Risk management (margin, liquidation). (6) Regulatory compliance (KYC/AML). (7) Multi-region replication. Our system demonstrates the same architectural patterns at a smaller scale.

**Q47: What would you change for a latency-sensitive HFT system?**
> (1) Lock-free or per-symbol-sharded matching. (2) DPDK for kernel bypass networking. (3) Huge pages for the memory pool (TLB misses matter at nanosecond scale). (4) CPU pinning and NUMA-aware memory allocation. (5) Binary protocol instead of gRPC (gRPC adds ~100μs overhead). (6) Shared memory IPC instead of network for co-located services. (7) FPGA for matching (sub-microsecond).

**Q48: Could you implement this in Rust?**
> Yes. Rust provides: `BTreeMap` (balanced tree, like `std::map`), custom allocators (arena/slab), `tokio` for async gRPC (`tonic`), `rdkafka` crate (wraps librdkafka). Advantages: memory safety (no use-after-free in intrusive linked list), no undefined behavior. Similar performance to C++. Main trade-off: Rust's borrow checker makes intrusive data structures harder to express safely — you'd use `unsafe` blocks or an arena allocator with indices instead of raw pointers.

**Q49: Why not use an in-memory database (like Redis) as the orderbook?**
> Redis is single-threaded and adds network roundtrip latency (~0.5ms). Our in-memory C++ orderbook matches in **single-digit microseconds** — 100× faster. Redis doesn't support the complex matching algorithm (price-time priority with partial fills). You'd need to implement matching in Lua scripts, losing the performance advantage. Redis is great for simple key-value ops, not complex stateful algorithms.

**Q50: Explain maker vs taker and why it matters.**
> **Maker**: Places a limit order that rests on the book, providing liquidity. **Taker**: Places an order that immediately matches against resting orders, consuming liquidity. The `is_buyer_maker` field in `TradeEvent` tracks this. Exchanges charge different fees: makers typically pay 0.1%, takers pay 0.2%. This incentivizes liquidity provision, keeping the orderbook deep. Our system tracks this attribution but doesn't implement fees.

**Q51: How would you add order book aggregation?**
> The engine already aggregates — each `DepthLevel` sums `total_volume` across all orders at that price. For further aggregation (e.g., grouping to nearest $100): `bucket = (price / bucket_size) * bucket_size` and sum volumes for same bucket. This would be done at the API level (gateway or frontend), not in the engine.

**Q52: What happens if Redis Pub/Sub drops messages?**
> Redis Pub/Sub is fire-and-forget — if the WS-Relay is momentarily disconnected from Redis, messages are lost. The impact is acceptable: depth updates are full snapshots (not deltas), so the next update overwrites the missed one. Trade events would be missed in the UI but are persisted via Kafka → DB-Filler. For guaranteed delivery, you'd use Redis Streams (persistent) or Kafka directly for the WS-Relay.

**Q53: How does the `fromBeginning: true` in DB-Filler work with restarts?**
> On first start, `fromBeginning: true` means the consumer reads from the earliest available offset. After processing, Kafka commits the offset for the consumer group. On restart, the consumer resumes from the last committed offset (NOT from the beginning again). So `fromBeginning: true` only affects the FIRST run — subsequent runs continue where they left off. This ensures no trades are missed or duplicated on restart.

**Q54: Why `NUMERIC` in PostgreSQL but `int64_t` in C++?**
> They represent the same precision differently. C++ uses `int64_t × 10⁸` for maximum performance (integer ops). PostgreSQL uses `NUMERIC(20,8)` for SQL compatibility (standard decimal type). The conversion happens at the boundary: `fixedToString(int64_value)` in C++ → string in proto → string in JSON → parsed by PostgreSQL as NUMERIC. Both maintain 8 decimal places of precision.

**Q55: What's the theoretical latency breakdown for an order?**
> | Step | Estimated Latency |
> |------|------------------|
> | Frontend → Gateway (HTTP) | ~1-2ms |
> | Rate limit check (Redis Lua) | ~0.3-0.5ms |
> | Auth middleware (JWT verify) | ~0.1ms |
> | Gateway → Engine (gRPC) | ~0.5-1ms |
> | Engine matching (mutex + orderbook) | **~5-50μs** |
> | Engine → Kafka produce (async, buffered) | ~0.1ms |
> | Engine → Redis PUBLISH (depth + trade) | ~0.5-1ms |
> | Engine → Gateway (gRPC response) | ~0.5-1ms |
> | Gateway → Frontend (HTTP response) | ~1-2ms |
> | **Total E2E (REST response)** | **~5-10ms** |
> | Redis → WS-Relay → Frontend | ~1-3ms |
> | Kafka → DB-Filler → PostgreSQL | ~20-100ms (async) |

---

## Summary Cheat Sheet

```
┌────────────────────────────────────────────────────────────────────┐
│                      QuantumTrade Stack                            │
├────────────────────────────────────────────────────────────────────┤
│ Frontend:  Next.js 14 + TailwindCSS + TradingView Charts  [:3000] │
│ Gateway:   Fastify + gRPC client + ioredis + JWT + pg      [:8080] │
│ Engine:    C++20 + gRPC + librdkafka + hiredis + prometheus [:50051]│
│ WS-Relay:  ws + ioredis psubscribe                         [:9000] │
│ DB-Filler: KafkaJS consumer + pg + DLQ                    [worker] │
│ Kafka:     2 topics: order-events (WAL) + trade-events     [:9092] │
│ Redis:     Pub/Sub (depth:*/trade:*) + token bucket        [:6379] │
│ PostgreSQL: users + balances + trades (NUMERIC precision)  [:5432] │
├────────────────────────────────────────────────────────────────────┤
│ Key Data Design:                                                   │
│  • Fixed-point: int64_t × 10⁸ (no floating-point in engine)       │
│  • Dual memory pools: 100K Orders + 10K Limits                    │
│  • Intrusive linked list: Order.prev/next (zero-alloc matching)   │
│  • shared_mutex: concurrent reads, exclusive writes                │
│  • Idempotency: per-user timestamp tracking                       │
├────────────────────────────────────────────────────────────────────┤
│ Key Patterns:                                                      │
│  Event Sourcing, CQRS, Circuit Breaker, Token Bucket,             │
│  Dead Letter Queue, Pub/Sub Fanout, Write-Ahead Log,              │
│  Object Pool, Intrusive Data Structure, UPSERT, Idempotency      │
├────────────────────────────────────────────────────────────────────┤
│ Data Flow:                                                         │
│  User → REST → Gateway → gRPC → Engine → Kafka order-events (WAL)│
│                                         → Kafka trade-events       │
│                                         → Redis PUBLISH depth/trade│
│                                                → WS-Relay → UI    │
│                          Kafka trade-events → DB-Filler → Postgres│
└────────────────────────────────────────────────────────────────────┘
```

---

> **You now understand the complete system**: architecture, every component, every data structure, every algorithm, every design decision, every trade-off, every failure mode. You're ready for any interview question about this project.
