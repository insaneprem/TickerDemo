#pragma once
#include "quantumtrade.grpc.pb.h"
#include "engine/matching_engine.h"
#include "kafka/async_producer.h"
#include "redis/publisher.h"
#include <grpcpp/grpcpp.h>

namespace quantumtrade {

class MatchingServiceImpl final : public MatchingEngine::Service {
private:
    MatchingEngineCore& engine_;
    AsyncProducer& order_producer_;
    AsyncProducer& trade_producer_;
    RedisPublisher& redis_publisher_;
public:
    MatchingServiceImpl(MatchingEngineCore& engine,
                        AsyncProducer& order_producer,
                        AsyncProducer& trade_producer,
                        RedisPublisher& redis_publisher);

    grpc::Status SubmitOrder(grpc::ServerContext* context,
                             const SubmitOrderRequest* request,
                             OrderResponse* response) override;

    grpc::Status CancelOrder(grpc::ServerContext* context,
                             const CancelOrderRequest* request,
                             OrderResponse* response) override;

    grpc::Status GetDepth(grpc::ServerContext* context,
                          const DepthRequest* request,
                          DepthResponse* response) override;
};

} // namespace quantumtrade
