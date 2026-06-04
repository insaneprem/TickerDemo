#include "service_impl.h"
#include "metrics/prometheus.h"
#include <chrono>
#include <sstream>
#include <iostream>

namespace quantumtrade {

MatchingServiceImpl::MatchingServiceImpl(MatchingEngineCore& engine,
                                         AsyncProducer& order_producer,
                                         AsyncProducer& trade_producer,
                                         RedisPublisher& redis_publisher)
    : engine_(engine),
      order_producer_(order_producer),
      trade_producer_(trade_producer),
      redis_publisher_(redis_publisher) {}

grpc::Status MatchingServiceImpl::SubmitOrder(grpc::ServerContext* context,
                                             const SubmitOrderRequest* request,
                                             OrderResponse* response) {
    auto start_time = std::chrono::high_resolution_clock::now();

    OrderId assigned_id = 0;
    Side side = (request->side() == OrderSide::BID) ? Side::BUY : Side::SELL;
    Type type = (request->type() == OrderType::LIMIT) ? Type::LIMIT : Type::MARKET;
    Price price = stringToFixed(request->price());
    Quantity qty = stringToFixed(request->quantity());

    auto trades = engine_.submit_order(
        assigned_id,
        request->user_id(),
        request->symbol(),
        side,
        type,
        price,
        qty,
        request->timestamp(),
        false // recovery_mode
    );

    if (assigned_id == 0) {
        response->set_error_message("Duplicate order request or execution rejected.");
        response->set_status(OrderStatus::REJECTED);
        return grpc::Status::OK;
    }

    response->set_order_id(assigned_id);

    Quantity filled_qty = 0;
    for (const auto& trade : trades) {
        filled_qty += trade.quantity;
    }
    Quantity remaining_qty = (type == Type::MARKET) ? 0 : (qty - filled_qty);

    response->set_filled_quantity(fixedToString(filled_qty));
    response->set_remaining_quantity(fixedToString(remaining_qty));

    if (filled_qty == 0) {
        response->set_status(OrderStatus::NEW);
    } else if (filled_qty < qty && type == Type::LIMIT) {
        response->set_status(OrderStatus::PARTIALLY_FILLED);
    } else {
        response->set_status(OrderStatus::FILLED);
    }

    std::string order_proto_bytes;
    request->SerializeToString(&order_proto_bytes);
    order_producer_.produce(std::to_string(assigned_id), order_proto_bytes);

    uint64_t current_ts = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();

    for (const auto& trade : trades) {
        auto* proto_trade = response->add_trades();
        proto_trade->set_trade_id(trade.trade_id);
        proto_trade->set_symbol(request->symbol());
        proto_trade->set_price(fixedToString(trade.price));
        proto_trade->set_quantity(fixedToString(trade.quantity));
        proto_trade->set_is_buyer_maker(trade.taker_is_buy);
        proto_trade->set_timestamp(current_ts);
        proto_trade->set_buyer_order_id(trade.taker_is_buy ? trade.taker_order_id : trade.maker_order_id);
        proto_trade->set_seller_order_id(trade.taker_is_buy ? trade.maker_order_id : trade.taker_order_id);
        proto_trade->set_buyer_user_id(trade.taker_is_buy ? trade.taker_user_id : trade.maker_user_id);
        proto_trade->set_seller_user_id(trade.taker_is_buy ? trade.maker_user_id : trade.taker_user_id);

        std::string trade_json = "{"
            "\"trade_id\":" + std::to_string(trade.trade_id) + ","
            "\"symbol\":\"" + request->symbol() + "\","
            "\"price\":\"" + fixedToString(trade.price) + "\","
            "\"quantity\":\"" + fixedToString(trade.quantity) + "\","
            "\"is_buyer_maker\":" + (trade.taker_is_buy ? "true" : "false") + ","
            "\"timestamp\":" + std::to_string(current_ts) + ","
            "\"buyer_order_id\":" + std::to_string(proto_trade->buyer_order_id()) + ","
            "\"seller_order_id\":" + std::to_string(proto_trade->seller_order_id()) + ","
            "\"buyer_user_id\":" + std::to_string(proto_trade->buyer_user_id()) + ","
            "\"seller_user_id\":" + std::to_string(proto_trade->seller_user_id()) +
            "}";

        trade_producer_.produce(request->symbol(), trade_json);
        redis_publisher_.publish("trade:" + request->symbol(), trade_json);
    }

    auto [bids, asks] = engine_.get_depth(request->symbol(), 20);
    std::string depth_json = "{"
        "\"symbol\":\"" + request->symbol() + "\","
        "\"bids\":[";
    for (size_t i = 0; i < bids.size(); ++i) {
        depth_json += "[\"" + fixedToString(bids[i].first) + "\",\"" + fixedToString(bids[i].second) + "\"]";
        if (i + 1 < bids.size()) depth_json += ",";
    }
    depth_json += "],\"asks\":[";
    for (size_t i = 0; i < asks.size(); ++i) {
        depth_json += "[\"" + fixedToString(asks[i].first) + "\",\"" + fixedToString(asks[i].second) + "\"]";
        if (i + 1 < asks.size()) depth_json += ",";
    }
    depth_json += "],\"timestamp\":" + std::to_string(current_ts) + "}";

    redis_publisher_.publish("depth:" + request->symbol(), depth_json);

    auto end_time = std::chrono::high_resolution_clock::now();
    double elapsed_us = std::chrono::duration<double, std::micro>(end_time - start_time).count();

    Metrics::instance().record_order(request->symbol(),
                                     request->side() == OrderSide::BID ? "BUY" : "SELL",
                                     request->type() == OrderType::LIMIT ? "LIMIT" : "MARKET");
    Metrics::instance().record_latency(elapsed_us);

    return grpc::Status::OK;
}

grpc::Status MatchingServiceImpl::CancelOrder(grpc::ServerContext* context,
                                             const CancelOrderRequest* request,
                                             OrderResponse* response) {
    auto start_time = std::chrono::high_resolution_clock::now();

    bool cancelled = engine_.cancel_order(request->symbol(), request->order_id());

    if (!cancelled) {
        response->set_error_message("Order not found or already filled.");
        response->set_status(OrderStatus::REJECTED);
        return grpc::Status::OK;
    }

    response->set_order_id(request->order_id());
    response->set_status(OrderStatus::CANCELLED);

    SubmitOrderRequest cancel_event;
    cancel_event.set_request_id(request->request_id());
    cancel_event.set_user_id(request->user_id());
    cancel_event.set_symbol(request->symbol());
    std::string cancel_proto_bytes;
    cancel_event.SerializeToString(&cancel_proto_bytes);
    order_producer_.produce(std::to_string(request->order_id()), cancel_proto_bytes);

    uint64_t current_ts = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();
    auto [bids, asks] = engine_.get_depth(request->symbol(), 20);
    std::string depth_json = "{"
        "\"symbol\":\"" + request->symbol() + "\","
        "\"bids\":[";
    for (size_t i = 0; i < bids.size(); ++i) {
        depth_json += "[\"" + fixedToString(bids[i].first) + "\",\"" + fixedToString(bids[i].second) + "\"]";
        if (i + 1 < bids.size()) depth_json += ",";
    }
    depth_json += "],\"asks\":[";
    for (size_t i = 0; i < asks.size(); ++i) {
        depth_json += "[\"" + fixedToString(asks[i].first) + "\",\"" + fixedToString(asks[i].second) + "\"]";
        if (i + 1 < asks.size()) depth_json += ",";
    }
    depth_json += "],\"timestamp\":" + std::to_string(current_ts) + "}";

    redis_publisher_.publish("depth:" + request->symbol(), depth_json);

    auto end_time = std::chrono::high_resolution_clock::now();
    double elapsed_us = std::chrono::duration<double, std::micro>(end_time - start_time).count();
    Metrics::instance().record_latency(elapsed_us);

    return grpc::Status::OK;
}

grpc::Status MatchingServiceImpl::GetDepth(grpc::ServerContext* context,
                                          const DepthRequest* request,
                                          DepthResponse* response) {
    auto [bids, asks] = engine_.get_depth(request->symbol(), request->levels());

    response->set_symbol(request->symbol());
    response->set_timestamp(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count());

    for (const auto& level : bids) {
        auto* bid_level = response->add_bids();
        bid_level->set_price(fixedToString(level.first));
        bid_level->set_quantity(fixedToString(level.second));
    }

    for (const auto& level : asks) {
        auto* ask_level = response->add_asks();
        ask_level->set_price(fixedToString(level.first));
        ask_level->set_quantity(fixedToString(level.second));
    }

    return grpc::Status::OK;
}

} // namespace quantumtrade
