'use client';

import React, { useEffect, useRef } from 'react';
import { createChart, ColorType, ISeriesApi } from 'lightweight-charts';

interface PriceChartProps {
  symbol: string;
  trades: any[];
}

export default function PriceChart({ symbol, trades }: PriceChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#181A20' },
        textColor: '#D1D4DC',
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.5)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.5)' },
      },
      width: chartContainerRef.current.clientWidth,
      height: 400,
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#0ecb81',
      downColor: '#f6465d',
      borderDownColor: '#f6465d',
      borderUpColor: '#0ecb81',
      wickDownColor: '#f6465d',
      wickUpColor: '#0ecb81',
    });

    candleSeriesRef.current = candleSeries;

    if (trades.length > 0) {
      const grouped: { [time: number]: any } = {};
      const sortedTrades = [...trades].sort((a, b) => new Date(a.executed_at).getTime() - new Date(b.executed_at).getTime());

      for (const t of sortedTrades) {
        const date = new Date(t.executed_at);
        const timeMin = Math.floor(date.getTime() / 60000) * 60;
        const price = parseFloat(t.price);

        if (!grouped[timeMin]) {
          grouped[timeMin] = { time: timeMin, open: price, high: price, low: price, close: price };
        } else {
          grouped[timeMin].high = Math.max(grouped[timeMin].high, price);
          grouped[timeMin].low = Math.min(grouped[timeMin].low, price);
          grouped[timeMin].close = price;
        }
      }

      const data = Object.values(grouped).sort((a: any, b: any) => a.time - b.time);
      if (data.length > 0) {
        candleSeries.setData(data as any[]);
      }
    }

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [trades]);

  return (
    <div className="bg-card border border-border rounded-lg p-4 flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-md font-semibold tracking-wider text-primary">{symbol} Candlestick Chart</h2>
        <span className="text-xs text-foreground/50">1m Interval</span>
      </div>
      <div ref={chartContainerRef} className="w-full flex-grow rounded overflow-hidden" style={{ minHeight: '350px' }} />
    </div>
  );
}
