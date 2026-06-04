'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';
import { useOrderBook } from '../hooks/useOrderBook';
import { getBalances, getHistoricalTrades, getTicker, deposit } from '../lib/api';
import PriceChart from '../components/PriceChart';
import DepthChart from '../components/DepthChart';
import OrderBook from '../components/OrderBook';
import TradeHistory from '../components/TradeHistory';
import OrderForm from '../components/OrderForm';
import { Wallet, Cpu, Network } from 'lucide-react';

export default function Home() {
  const symbol = 'BTC_USDT';
  const userId = 1;

  const [balances, setBalances] = useState<{ asset: string; available: string }[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [tickerPrice, setTickerPrice] = useState<string | null>(null);

  const { bids, asks, updateOrderBook } = useOrderBook();

  const loadUserData = useCallback(async () => {
    try {
      const bal = await getBalances(userId);
      setBalances(bal);
    } catch (err) {
      console.error('Failed to load user balances:', err);
    }
  }, [userId]);

  const loadMarketData = useCallback(async () => {
    try {
      const historical = await getHistoricalTrades(symbol);
      setTrades(historical);
      const ticker = await getTicker(symbol);
      if (ticker) setTickerPrice(ticker.price);
    } catch (err) {
      console.error('Failed to load historical trades:', err);
    }
  }, [symbol]);

  useEffect(() => {
    loadUserData();
    loadMarketData();
  }, [loadUserData, loadMarketData]);

  const handleWsMessage = useCallback((channel: string, data: any) => {
    if (channel === `depth:${symbol}`) {
      updateOrderBook(data.bids, data.asks);
    } else if (channel === `trade:${symbol}`) {
      setTickerPrice(data.price);
      setTrades((prev) => [
        {
          price: data.price,
          quantity: data.quantity,
          is_buyer_maker: data.is_buyer_maker,
          executed_at: new Date(data.timestamp).toISOString(),
        },
        ...prev,
      ].slice(0, 100));
      loadUserData();
    }
  }, [symbol, updateOrderBook, loadUserData]);

  const { connected, subscribe } = useWebSocket(handleWsMessage);

  useEffect(() => {
    if (connected) {
      subscribe(`depth:${symbol}`);
      subscribe(`trade:${symbol}`);
    }
  }, [connected, subscribe, symbol]);

  const handleDepositMock = async () => {
    try {
      await deposit(userId, 'USDT', 10000);
      await deposit(userId, 'BTC', 0.25);
      await loadUserData();
    } catch (err) {
      console.error('Failed to deposit:', err);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans">
      <header className="flex items-center justify-between px-6 py-4 bg-card border-b border-border shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-primary to-primary/60 flex items-center justify-center font-bold text-background text-lg shadow-lg">
            Q
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-wider bg-gradient-to-r from-primary to-white bg-clip-text text-transparent">
              QUANTUMTRADE
            </h1>
            <p className="text-[10px] text-foreground/40 font-mono">HIGH-FREQUENCY POLYGLOT MATCHING ENGINE</p>
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs font-mono">
          <div className="flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5 text-primary" />
            <span>Matching:</span>
            <span className="flex items-center gap-1.5 text-success font-semibold">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
              ONLINE
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Network className="w-3.5 h-3.5 text-primary" />
            <span>Relay:</span>
            <span className={`flex items-center gap-1.5 font-semibold ${connected ? 'text-success' : 'text-danger'}`}>
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-success animate-pulse' : 'bg-danger'}`} />
              {connected ? 'CONNECTED' : 'OFFLINE'}
            </span>
          </div>

          <button
            onClick={handleDepositMock}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-background font-bold py-1.5 px-3 rounded shadow transition-all cursor-pointer text-xs active:scale-95"
          >
            <Wallet className="w-3.5 h-3.5" />
            Mock Deposit
          </button>
        </div>
      </header>

      <main className="flex-grow grid grid-cols-12 gap-4 p-4 max-w-[1600px] w-full mx-auto">
        <div className="col-span-8 flex flex-col gap-4">
          <div className="flex-grow">
            <PriceChart symbol={symbol} trades={trades} />
          </div>
          <div className="h-[250px]">
            <DepthChart bids={bids} asks={asks} />
          </div>
        </div>

        <div className="col-span-2">
          <OrderBook bids={bids} asks={asks} currentPrice={tickerPrice} />
        </div>

        <div className="col-span-2 flex flex-col gap-4">
          <div className="flex-grow">
            <OrderForm symbol={symbol} balances={balances} onOrderSuccess={loadUserData} />
          </div>
          <div className="h-[300px]">
            <TradeHistory trades={trades} />
          </div>
        </div>
      </main>
    </div>
  );
}
