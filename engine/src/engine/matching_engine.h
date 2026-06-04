#pragma once
#include "orderbook/orderbook.h"
#include <unordered_map>
#include <shared_mutex>
#include <memory>
#include <string>

namespace quantumtrade {

class MatchingEngineCore {
private:
    std::unordered_map<std::string, std::unique_ptr<OrderBook>> books_;
    mutable std::shared_mutex mutex_;
    uint64_t next_order_id_ = 1;
    std::unordered_map<UserId, uint64_t> last_sequence_; // Idempotency

    OrderBook* get_or_create_book(const std::string& symbol);

public:
    MatchingEngineCore() = default;

    // Returns trades and assigns order_id via reference
    std::vector<MatchTrade> submit_order(OrderId& assigned_id, UserId user_id,
                                         const std::string& symbol, Side side, Type type,
                                         Price price, Quantity qty, uint64_t timestamp,
                                         bool recovery_mode = false);

    bool cancel_order(const std::string& symbol, OrderId order_id);

    std::pair<std::vector<std::pair<Price, Quantity>>,
              std::vector<std::pair<Price, Quantity>>>
    get_depth(const std::string& symbol, int levels) const;
};

} // namespace quantumtrade
