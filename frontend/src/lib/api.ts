const GATEWAY_URL = process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:8080';

export async function submitOrder(order: {
  symbol: string;
  side: 'BUY' | 'SELL';
  type: 'LIMIT' | 'MARKET';
  price?: string;
  quantity: string;
}) {
  const res = await fetch(`${GATEWAY_URL}/api/v1/order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(order),
  });
  return res.json();
}

export async function cancelOrder(orderId: number, symbol: string) {
  const res = await fetch(`${GATEWAY_URL}/api/v1/order/${orderId}?symbol=${symbol}`, {
    method: 'DELETE',
  });
  return res.json();
}

export async function getBalances(userId: number) {
  const res = await fetch(`${GATEWAY_URL}/api/v1/user/${userId}/balances`);
  return res.json();
}

export async function deposit(userId: number, asset: string, amount: number) {
  const res = await fetch(`${GATEWAY_URL}/api/v1/user/${userId}/deposit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ asset, amount }),
  });
  return res.json();
}

export async function getHistoricalTrades(symbol: string, limit = 50) {
  const res = await fetch(`${GATEWAY_URL}/api/v1/trades?symbol=${symbol}&limit=${limit}`);
  return res.json();
}

export async function getTicker(symbol: string) {
  const res = await fetch(`${GATEWAY_URL}/api/v1/ticker?symbol=${symbol}`);
  return res.json();
}
