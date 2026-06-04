#pragma once
#include "types/common.h"

namespace quantumtrade {

enum class Side { BUY, SELL };
enum class Type { LIMIT, MARKET };

struct Order {
    OrderId id = 0;
    UserId user_id = 0;
    Side side = Side::BUY;
    Type type = Type::LIMIT;
    Price price = 0;
    Quantity quantity = 0;
    Quantity filled_quantity = 0;
    uint64_t timestamp = 0;

    // Intrusive doubly-linked list pointers (zero overhead vs std::list)
    Order* prev = nullptr;
    Order* next = nullptr;

    Quantity remaining() const { return quantity - filled_quantity; }
};

} // namespace quantumtrade
