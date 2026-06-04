'use client';

import React from 'react';
import { DepthLevel } from '../hooks/useOrderBook';

interface DepthChartProps {
  bids: DepthLevel[];
  asks: DepthLevel[];
}

export default function DepthChart({ bids, asks }: DepthChartProps) {
  const sortedBids = [...bids].slice(0, 20);
  const sortedAsks = [...asks].slice(0, 20);

  if (sortedBids.length === 0 && sortedAsks.length === 0) {
    return (
      <div className="bg-card border border-border rounded-lg p-4 flex flex-col items-center justify-center min-h-[200px]">
        <span className="text-foreground/30 text-sm">No depth data available.</span>
      </div>
    );
  }

  let bidCumulative = 0;
  const bidsCumData = sortedBids.map((b) => {
    bidCumulative += parseFloat(b.quantity);
    return { price: parseFloat(b.price), volume: bidCumulative };
  });

  let askCumulative = 0;
  const asksCumData = sortedAsks.map((a) => {
    askCumulative += parseFloat(a.quantity);
    return { price: parseFloat(a.price), volume: askCumulative };
  });

  const maxVolume = Math.max(bidCumulative, askCumulative, 1.0);

  const allPrices = [...bidsCumData.map((b) => b.price), ...asksCumData.map((a) => a.price)];
  const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : 0;
  const maxPrice = allPrices.length > 0 ? Math.max(...allPrices) : 100000;
  const priceRange = maxPrice - minPrice || 1.0;

  const width = 600;
  const height = 200;
  const padding = 20;

  const getX = (price: number) => {
    return padding + ((price - minPrice) / priceRange) * (width - 2 * padding);
  };

  const getY = (volume: number) => {
    return height - padding - (volume / maxVolume) * (height - 2 * padding);
  };

  const bidsPoints = bidsCumData.map((d) => `${getX(d.price)},${getY(d.volume)}`);
  if (bidsCumData.length > 0) {
    const first = bidsCumData[0];
    const last = bidsCumData[bidsCumData.length - 1];
    bidsPoints.unshift(`${getX(first.price)},${height - padding}`);
    bidsPoints.push(`${getX(last.price)},${height - padding}`);
  }
  const bidsPath = bidsPoints.join(' ');

  const asksPoints = asksCumData.map((d) => `${getX(d.price)},${getY(d.volume)}`);
  if (asksCumData.length > 0) {
    const first = asksCumData[0];
    const last = asksCumData[asksCumData.length - 1];
    asksPoints.unshift(`${getX(first.price)},${height - padding}`);
    asksPoints.push(`${getX(last.price)},${height - padding}`);
  }
  const asksPath = asksPoints.join(' ');

  return (
    <div className="bg-card border border-border rounded-lg p-4 flex flex-col h-full">
      <h2 className="text-md font-semibold tracking-wider text-primary mb-4 font-sans">Market Depth</h2>
      <div className="relative w-full flex-grow flex items-center justify-center">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          {bidsCumData.length > 0 && (
            <polygon points={bidsPath} fill="rgba(14, 203, 129, 0.15)" stroke="#0ecb81" strokeWidth="1.5" />
          )}
          {asksCumData.length > 0 && (
            <polygon points={asksPath} fill="rgba(246, 70, 93, 0.15)" stroke="#f6465d" strokeWidth="1.5" />
          )}
          <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#2B3139" strokeWidth="1" />
        </svg>
      </div>
    </div>
  );
}
