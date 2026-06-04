'use client';

import React from 'react';
import { DepthLevel } from '../hooks/useOrderBook';

interface OrderBookProps {
  bids: DepthLevel[];
  asks: DepthLevel[];
  currentPrice: string | null;
}

export default function OrderBook({ bids, asks, currentPrice }: OrderBookProps) {
  const displayAsks = [...asks].slice(0, 10).reverse();
  const displayBids = [...bids].slice(0, 10);

  const maxTotalVolume = Math.max(
    ...displayAsks.map((a) => parseFloat(a.quantity)),
    ...displayBids.map((b) => parseFloat(b.quantity)),
    1.0
  );

  return (
    <div className="bg-card border border-border rounded-lg p-4 flex flex-col h-full font-mono text-sm">
      <h2 className="text-md font-semibold tracking-wider text-primary mb-4 font-sans">Order Book</h2>

      <div className="grid grid-cols-3 text-xs text-foreground/50 pb-2 border-b border-border mb-2 font-sans">
        <span>Price (USDT)</span>
        <span className="text-right">Size (BTC)</span>
        <span className="text-right">Total</span>
      </div>

      <div className="flex-grow flex flex-col justify-end min-h-[180px]">
        {displayAsks.map((level, idx) => {
          const qty = parseFloat(level.quantity);
          const percent = (qty / maxTotalVolume) * 100;
          return (
            <div key={`ask-${idx}`} className="relative grid grid-cols-3 py-1 cursor-pointer hover:bg-white/5 transition-colors">
              <div
                className="absolute right-0 top-0 bottom-0 bg-danger/10 z-0 pointer-events-none transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
              <span className="text-danger z-10">{parseFloat(level.price).toFixed(2)}</span>
              <span className="text-right z-10">{qty.toFixed(4)}</span>
              <span className="text-right z-10 text-foreground/75">{(parseFloat(level.price) * qty).toFixed(2)}</span>
            </div>
          );
        })}
      </div>

      <div className="py-3 border-y border-border my-2 text-center">
        {currentPrice ? (
          <span className="text-lg font-bold text-success tracking-wide">
            {parseFloat(currentPrice).toFixed(2)} USDT
          </span>
        ) : (
          <span className="text-foreground/50 italic">Waiting for trades...</span>
        )}
      </div>

      <div className="flex-grow min-h-[180px]">
        {displayBids.map((level, idx) => {
          const qty = parseFloat(level.quantity);
          const percent = (qty / maxTotalVolume) * 100;
          return (
            <div key={`bid-${idx}`} className="relative grid grid-cols-3 py-1 cursor-pointer hover:bg-white/5 transition-colors">
              <div
                className="absolute right-0 top-0 bottom-0 bg-success/10 z-0 pointer-events-none transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
              <span className="text-success z-10">{parseFloat(level.price).toFixed(2)}</span>
              <span className="text-right z-10">{qty.toFixed(4)}</span>
              <span className="text-right z-10 text-foreground/75">{(parseFloat(level.price) * qty).toFixed(2)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
