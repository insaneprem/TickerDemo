#pragma once
#include "order.h"
#include "limit.h"
#include "memory_pool.h"
#include <map>
#include <unordered_map>
#include <vector>
#include <string>

namespace quantumtrade {

struct MatchTrade {
    uint64_t trade_id;
    OrderId maker_order_id;
    OrderId taker_order_id;
    Price price;
    Quantity quantity;
    UserId maker_user_id;
    UserId taker_user_id;
    bool taker_is_buy;
};

class OrderBook {
private:
    std::string symbol_;
    std::map<Price, Limit*, std::greater<Price>> bids_; // Highest first
    std::map<Price, Limit*, std::less<Price>>    asks_; // Lowest first
    std::unordered_map<OrderId, Order*> order_map_;

    MemoryPool<Order> order_pool_;
    MemoryPool<Limit> limit_pool_;
    uint64_t next_trade_id_ = 1;

    Limit* get_or_create_limit(Price price, Side side);
    void remove_empty_limit(Price price, Side side);

public:
    explicit OrderBook(std::string symbol, size_t max_orders = 100000, size_t max_limits = 10000);

    std::vector<MatchTrade> add_order(OrderId id, UserId user_id, Side side,
                                      Type type, Price price, Quantity qty, uint64_t ts);
    bool cancel_order(OrderId order_id);

    std::vector<std::pair<Price, Quantity>> get_depth(Side side, int levels) const;
    Price best_bid() const;
    Price best_ask() const;
    size_t order_count() const { return order_map_.size(); }
};

} // namespace quantumtrade
