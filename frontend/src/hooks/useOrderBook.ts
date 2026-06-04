import { useState, useCallback } from 'react';

export interface DepthLevel {
  price: string;
  quantity: string;
}

export function useOrderBook() {
  const [bids, setBids] = useState<DepthLevel[]>([]);
  const [asks, setAsks] = useState<DepthLevel[]>([]);

  const updateOrderBook = useCallback((bidsData: [string, string][], asksData: [string, string][]) => {
    setBids(bidsData.map(([price, quantity]) => ({ price, quantity })));
    setAsks(asksData.map(([price, quantity]) => ({ price, quantity })));
  }, []);

  return { bids, asks, updateOrderBook };
}
