import { pool } from '../db/client';

export interface TradeMessage {
  trade_id: number;
  symbol: string;
  price: string;
  quantity: string;
  is_buyer_maker: boolean;
  timestamp: number;
  buyer_order_id: number;
  seller_order_id: number;
  buyer_user_id: number;
  seller_user_id: number;
}

async function updateBalance(client: any, userId: number, asset: string, change: number) {
  await client.query(
    `INSERT INTO balances (user_id, asset, available, locked)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (user_id, asset)
     DO UPDATE SET available = balances.available + EXCLUDED.available`,
    [userId, asset, change]
  );
}

export async function handleTrade(trade: TradeMessage) {
  const client = await pool.connect();
  try {
    const priceNum = parseFloat(trade.price);
    const qtyNum = parseFloat(trade.quantity);
    const cost = priceNum * qtyNum;

    // e.g. BTC_USDT -> base = BTC, quote = USDT
    const [baseAsset, quoteAsset] = trade.symbol.split('_');

    await client.query('BEGIN');

    // 1. Update buyer balances (pays quoteAsset, receives baseAsset)
    await updateBalance(client, trade.buyer_user_id, quoteAsset, -cost);
    await updateBalance(client, trade.buyer_user_id, baseAsset, qtyNum);

    // 2. Update seller balances (pays baseAsset, receives quoteAsset)
    await updateBalance(client, trade.seller_user_id, baseAsset, -qtyNum);
    await updateBalance(client, trade.seller_user_id, quoteAsset, cost);

    // 3. Insert trade log
    await client.query(
      `INSERT INTO trades (
        trade_id, symbol, price, quantity, buyer_order_id, seller_order_id,
        buyer_user_id, seller_user_id, is_buyer_maker, executed_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TO_TIMESTAMP($10 / 1000.0))
       ON CONFLICT (trade_id) DO NOTHING`,
      [
        trade.trade_id,
        trade.symbol,
        trade.price,
        trade.quantity,
        trade.buyer_order_id,
        trade.seller_order_id,
        trade.buyer_user_id,
        trade.seller_user_id,
        trade.is_buyer_maker,
        trade.timestamp
      ]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
