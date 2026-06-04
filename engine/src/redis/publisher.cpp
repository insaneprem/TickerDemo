#include "publisher.h"
#include <iostream>
#include <stdexcept>

namespace quantumtrade {

RedisPublisher::RedisPublisher(std::string redis_url)
    : redis_url_(std::move(redis_url)) {
    connect();
}

RedisPublisher::~RedisPublisher() {
    if (context_) {
        redisFree(context_);
    }
}

void RedisPublisher::connect() {
    if (context_) {
        redisFree(context_);
        context_ = nullptr;
    }

    std::string host = "127.0.0.1";
    int port = 6379;

    std::string url = redis_url_;
    if (url.rfind("redis://", 0) == 0) {
        url = url.substr(8);
    }
    size_t colon = url.find(':');
    if (colon != std::string::npos) {
        host = url.substr(0, colon);
        port = std::stoi(url.substr(colon + 1));
    } else {
        host = url;
    }

    context_ = redisConnect(host.c_str(), port);
    if (!context_ || context_->err) {
        std::string errstr = context_ ? context_->errstr : "unknown error";
        if (context_) {
            redisFree(context_);
            context_ = nullptr;
        }
        throw std::runtime_error("Failed to connect to Redis at " + host + ":" + std::to_string(port) + ": " + errstr);
    }
}

bool RedisPublisher::publish(const std::string& channel, const std::string& message) {
    if (!context_) {
        try {
            connect();
        } catch (const std::exception& e) {
            std::cerr << "% Redis reconnect failed: " << e.what() << std::endl;
            return false;
        }
    }

    auto* reply = static_cast<redisReply*>(redisCommand(context_, "PUBLISH %s %s", channel.c_str(), message.c_str()));
    if (!reply) {
        std::cerr << "% Redis PUBLISH error: command returned NULL. Reconnecting..." << std::endl;
        try {
            connect();
        } catch (...) {}
        return false;
    }

    bool success = true;
    if (context_->err) {
        std::cerr << "% Redis command error: " << context_->errstr << std::endl;
        success = false;
    }

    freeReplyObject(reply);
    return success;
}

} // namespace quantumtrade
