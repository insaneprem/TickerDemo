'use client';

import React, { useState } from 'react';
import { submitOrder } from '../lib/api';

interface OrderFormProps {
  symbol: string;
  balances: { asset: string; available: string }[];
  onOrderSuccess: () => void;
}

export default function OrderForm({ symbol, balances, onOrderSuccess }: OrderFormProps) {
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [type, setType] = useState<'LIMIT' | 'MARKET'>('LIMIT');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [baseAsset, quoteAsset] = symbol.split('_');
  const userBalances = {
    base: balances.find((b) => b.asset === baseAsset)?.available || '0.00000000',
    quote: balances.find((b) => b.asset === quoteAsset)?.available || '0.00000000',
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quantity || (type === 'LIMIT' && !price)) return;

    setLoading(true);
    setMessage(null);

    try {
      const response = await submitOrder({
        symbol,
        side,
        type,
        price: type === 'LIMIT' ? price : undefined,
        quantity,
      });

      if (response.error_message || response.error) {
        setMessage({ type: 'error', text: response.error_message || response.error });
      } else {
        setMessage({ type: 'success', text: `Order submitted! ID: ${response.orderId || 'executed'}` });
        setQuantity('');
        if (type === 'LIMIT') setPrice('');
        onOrderSuccess();
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: 'Failed to submit order: ' + err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-card border border-border rounded-lg p-4 flex flex-col h-full">
      <h2 className="text-md font-semibold tracking-wider text-primary mb-4 font-sans">Trade</h2>

      <div className="flex border border-border rounded overflow-hidden mb-4">
        <button
          onClick={() => setSide('BUY')}
          className={`flex-1 py-2 font-bold transition-all ${
            side === 'BUY' ? 'bg-success text-white' : 'bg-transparent text-foreground/50 hover:text-foreground'
          }`}
        >
          Buy
        </button>
        <button
          onClick={() => setSide('SELL')}
          className={`flex-1 py-2 font-bold transition-all ${
            side === 'SELL' ? 'bg-danger text-white' : 'bg-transparent text-foreground/50 hover:text-foreground'
          }`}
        >
          Sell
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 text-sm">
        <div className="flex border border-border rounded overflow-hidden p-0.5 bg-background">
          <button
            type="button"
            onClick={() => setType('LIMIT')}
            className={`flex-1 py-1.5 rounded transition-all text-xs font-semibold ${
              type === 'LIMIT' ? 'bg-card text-foreground' : 'text-foreground/45 hover:text-foreground/80'
            }`}
          >
            Limit
          </button>
          <button
            type="button"
            onClick={() => setType('MARKET')}
            className={`flex-1 py-1.5 rounded transition-all text-xs font-semibold ${
              type === 'MARKET' ? 'bg-card text-foreground' : 'text-foreground/45 hover:text-foreground/80'
            }`}
          >
            Market
          </button>
        </div>

        <div className="flex justify-between text-xs text-foreground/50 px-1">
          <span>Available:</span>
          <span>
            {side === 'BUY'
              ? `${parseFloat(userBalances.quote).toFixed(2)} ${quoteAsset}`
              : `${parseFloat(userBalances.base).toFixed(6)} ${baseAsset}`}
          </span>
        </div>

        {type === 'LIMIT' && (
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-foreground/60 px-0.5">Price ({quoteAsset})</label>
            <input
              type="number"
              step="0.01"
              required
              placeholder="0.00"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="bg-background border border-border rounded p-2.5 text-foreground focus:outline-none focus:border-primary font-mono"
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-foreground/60 px-0.5">Quantity ({baseAsset})</label>
          <input
            type="number"
            step="0.0001"
            required
            placeholder="0.0000"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="bg-background border border-border rounded p-2.5 text-foreground focus:outline-none focus:border-primary font-mono"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className={`w-full py-3 rounded font-bold text-white transition-all cursor-pointer ${
            side === 'BUY'
              ? 'bg-success hover:bg-success/90 shadow-[0_4px_12px_rgba(14,203,129,0.2)]'
              : 'bg-danger hover:bg-danger/90 shadow-[0_4px_12px_rgba(246,70,93,0.2)]'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {loading ? 'Submitting...' : `${side === 'BUY' ? 'Buy' : 'Sell'} ${baseAsset}`}
        </button>

        {message && (
          <div
            className={`p-3 rounded border text-xs leading-relaxed ${
              message.type === 'success'
                ? 'bg-success/10 border-success/35 text-success'
                : 'bg-danger/10 border-danger/35 text-danger'
            }`}
          >
            {message.text}
          </div>
        )}
      </form>
    </div>
  );
}
