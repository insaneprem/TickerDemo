#include "log_replayer.h"
#include "quantumtrade.pb.h"
#include <iostream>
#include <stdexcept>
#include <ctime>

namespace quantumtrade {

LogReplayer::LogReplayer(std::string brokers, std::string topic_name)
    : brokers_(std::move(brokers)), topic_name_(std::move(topic_name)) {

    std::string errstr;
    std::unique_ptr<RdKafka::Conf> conf(RdKafka::Conf::create(RdKafka::Conf::CONF_GLOBAL));

    if (conf->set("metadata.broker.list", brokers_, errstr) != RdKafka::Conf::CONF_OK) {
        throw std::runtime_error("Failed to set broker list: " + errstr);
    }

    std::string group_id = "engine-replay-temp-" + std::to_string(std::hash<std::string>{}(brokers_ + topic_name_) ^ std::time(nullptr));
    if (conf->set("group.id", group_id, errstr) != RdKafka::Conf::CONF_OK) {
        throw std::runtime_error("Failed to set group id: " + errstr);
    }

    if (conf->set("enable.auto.commit", "false", errstr) != RdKafka::Conf::CONF_OK) {
        throw std::runtime_error("Failed to set enable.auto.commit: " + errstr);
    }

    consumer_.reset(RdKafka::KafkaConsumer::create(conf.get(), errstr));
    if (!consumer_) {
        throw std::runtime_error("Failed to create consumer: " + errstr);
    }
}

size_t LogReplayer::replay(MatchingEngineCore& engine) {
    std::string errstr;

    std::vector<RdKafka::TopicPartition*> partitions;
    partitions.push_back(RdKafka::TopicPartition::create(topic_name_, 0, RdKafka::Topic::OFFSET_BEGINNING));

    RdKafka::ErrorCode err = consumer_->assign(partitions);
    if (err != RdKafka::ERR_NO_ERROR) {
        throw std::runtime_error("Failed to assign partitions: " + RdKafka::err2str(err));
    }

    std::cout << "[RECOVERY] Starting WAL replay from topic: " << topic_name_ << " partition 0..." << std::endl;

    size_t count = 0;
    while (true) {
        std::unique_ptr<RdKafka::Message> msg(consumer_->consume(1000)); // 1s timeout
        if (msg->err() == RdKafka::ERR__TIMED_OUT) {
            std::cout << "[RECOVERY] WAL replay finished. Timeout hit (no more messages)." << std::endl;
            break;
        }
        if (msg->err() == RdKafka::ERR__PARTITION_EOF) {
            continue;
        }
        if (msg->err() != RdKafka::ERR_NO_ERROR) {
            std::cerr << "[RECOVERY] Consume error: " << msg->errstr() << std::endl;
            break;
        }

        SubmitOrderRequest proto_req;
        if (!proto_req.ParseFromArray(msg->payload(), msg->len())) {
            std::cerr << "[RECOVERY] Failed to deserialize SubmitOrderRequest protobuf payload." << std::endl;
            continue;
        }

        OrderId assigned_id = 0;
        Side side = (proto_req.side() == OrderSide::BID) ? Side::BUY : Side::SELL;
        Type type = (proto_req.type() == OrderType::LIMIT) ? Type::LIMIT : Type::MARKET;
        Price price = stringToFixed(proto_req.price());
        Quantity qty = stringToFixed(proto_req.quantity());

        engine.submit_order(
            assigned_id,
            proto_req.user_id(),
            proto_req.symbol(),
            side,
            type,
            price,
            qty,
            proto_req.timestamp(),
            true // recovery_mode
        );
        count++;
    }

    RdKafka::TopicPartition::destroy(partitions);
    return count;
}

} // namespace quantumtrade
