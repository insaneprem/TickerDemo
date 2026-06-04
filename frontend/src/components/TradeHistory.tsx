'use client';

import React from 'react';

interface TradeHistoryProps {
  trades: any[];
}

export default function TradeHistory({ trades }: TradeHistoryProps) {
  const displayTrades = [...trades]
    .sort((a, b) => new Date(b.executed_at).getTime() - new Date(a.executed_at).getTime())
    .slice(0, 30);

  return (
    <div className="bg-card border border-border rounded-lg p-4 flex flex-col h-full font-mono text-sm">
      <h2 className="text-md font-semibold tracking-wider text-primary mb-4 font-sans">Recent Trades</h2>

      <div className="grid grid-cols-3 text-xs text-foreground/50 pb-2 border-b border-border mb-2 font-sans">
        <span>Price (USDT)</span>
        <span className="text-right">Size (BTC)</span>
        <span className="text-right">Time</span>
      </div>

      <div className="flex-grow overflow-y-auto max-h-[350px] pr-1">
        {displayTrades.length === 0 ? (
          <div className="text-center text-foreground/30 py-8 font-sans">No trades executed yet.</div>
        ) : (
          displayTrades.map((trade, idx) => {
            const date = new Date(trade.executed_at);
            const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            const isBuy = !trade.is_buyer_maker;

            return (
              <div key={`history-${idx}`} className="grid grid-cols-3 py-1 hover:bg-white/5 transition-colors">
                <span className={isBuy ? 'text-success' : 'text-danger'}>
                  {parseFloat(trade.price).toFixed(2)}
                </span>
                <span className="text-right text-foreground/90">
                  {parseFloat(trade.quantity).toFixed(4)}
                </span>
                <span className="text-right text-foreground/40 text-xs self-center">
                  {timeStr}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
