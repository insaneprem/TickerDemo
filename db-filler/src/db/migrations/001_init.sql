CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS balances (
  user_id INT NOT NULL,
  asset VARCHAR(20) NOT NULL,
  available NUMERIC(20, 8) NOT NULL DEFAULT 0,
  locked NUMERIC(20, 8) NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, asset)
);

CREATE TABLE IF NOT EXISTS trades (
  trade_id BIGINT PRIMARY KEY,
  symbol VARCHAR(20) NOT NULL,
  price NUMERIC(20, 8) NOT NULL,
  quantity NUMERIC(20, 8) NOT NULL,
  buyer_order_id BIGINT NOT NULL,
  seller_order_id BIGINT NOT NULL,
  buyer_user_id BIGINT NOT NULL,
  seller_user_id BIGINT NOT NULL,
  is_buyer_maker BOOLEAN NOT NULL,
  executed_at TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trades_symbol_executed ON trades(symbol, executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_balances_user ON balances(user_id);
