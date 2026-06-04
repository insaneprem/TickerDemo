#pragma once
#include "engine/matching_engine.h"
#include <string>
#include <memory>
#include <librdkafka/rdkafkacpp.h>

namespace quantumtrade {

class LogReplayer {
private:
    std::string brokers_;
    std::string topic_name_;
    std::unique_ptr<RdKafka::KafkaConsumer> consumer_;
public:
    LogReplayer(std::string brokers, std::string topic_name);
    ~LogReplayer() = default;

    size_t replay(MatchingEngineCore& engine);
};

} // namespace quantumtrade
