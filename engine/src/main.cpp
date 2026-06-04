#include "engine/matching_engine.h"
#include "grpc/service_impl.h"
#include "kafka/async_producer.h"
#include "kafka/log_replayer.h"
#include "redis/publisher.h"
#include "metrics/prometheus.h"
#include <iostream>
#include <string>
#include <thread>
#include <chrono>
#include <cstdlib>
#include <grpcpp/grpcpp.h>

std::string getEnv(const std::string& key, const std::string& defaultValue) {
    const char* val = std::getenv(key.c_str());
    return val ? std::string(val) : defaultValue;
}

int main() {
    std::cout << "[MAIN] Starting QuantumTrade Matching Engine..." << std::endl;

    std::string kafka_brokers = getEnv("KAFKA_BROKERS", "localhost:9092");
    std::string redis_url = getEnv("REDIS_URL", "redis://127.0.0.1:6379");
    std::string grpc_port = getEnv("GRPC_PORT", "50051");
    std::string metrics_port = getEnv("METRICS_PORT", "9090");

    quantumtrade::MatchingEngineCore engine;

    try {
        quantumtrade::LogReplayer replayer(kafka_brokers, "order-events");
        size_t replayed = replayer.replay(engine);
        std::cout << "[MAIN] Successfully replayed " << replayed << " events from WAL." << std::endl;
    } catch (const std::exception& e) {
        std::cerr << "[MAIN] WAL replay failed: " << e.what() << ". Starting with clean state." << std::endl;
    }

    quantumtrade::Metrics::instance(metrics_port);

    quantumtrade::RedisPublisher redis_publisher(redis_url);
    quantumtrade::AsyncProducer order_producer(kafka_brokers, "order-events");
    quantumtrade::AsyncProducer trade_producer(kafka_brokers, "trade-events");

    quantumtrade::MatchingServiceImpl service(engine, order_producer, trade_producer, redis_publisher);

    std::string server_address = "0.0.0.0:" + grpc_port;
    grpc::ServerBuilder builder;
    builder.AddListeningPort(server_address, grpc::InsecureServerCredentials());
    builder.RegisterService(&service);

    std::unique_ptr<grpc::Server> server(builder.BuildAndStart());
    std::cout << "[MAIN] gRPC Server listening on " << server_address << std::endl;

    std::thread poll_thread([&order_producer, &trade_producer]() {
        while (true) {
            order_producer.poll();
            trade_producer.poll();
            std::this_thread::sleep_for(std::chrono::milliseconds(5));
        }
    });
    poll_thread.detach();

    server->Wait();
    return 0;
}
