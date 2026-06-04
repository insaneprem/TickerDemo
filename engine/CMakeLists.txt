cmake_minimum_required(VERSION 3.20)
project(quantumtrade-engine CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(Protobuf REQUIRED)
find_package(gRPC REQUIRED)
find_package(Threads REQUIRED)

find_library(RDKAFKA_LIBRARY NAMES rdkafka)
find_library(RDKAFKACPP_LIBRARY NAMES rdkafkacpp)
find_library(HIREDIS_LIBRARY NAMES hiredis)
find_library(PROMETHEUS_CPP_CORE_LIBRARY NAMES prometheus-cpp-core)
find_library(PROMETHEUS_CPP_PULL_LIBRARY NAMES prometheus-cpp-pull)

include_directories(
    ${CMAKE_CURRENT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_BINARY_DIR}
)

set(PROTO_SRC_DIR ${CMAKE_CURRENT_SOURCE_DIR}/../proto)
set(PROTO_OUT_DIR ${CMAKE_CURRENT_BINARY_DIR})

file(MAKE_DIRECTORY ${PROTO_OUT_DIR})

add_custom_command(
    OUTPUT
        ${PROTO_OUT_DIR}/quantumtrade.pb.h
        ${PROTO_OUT_DIR}/quantumtrade.pb.cc
        ${PROTO_OUT_DIR}/quantumtrade.grpc.pb.h
        ${PROTO_OUT_DIR}/quantumtrade.grpc.pb.cc
    COMMAND protobuf::protoc
        --proto_path=${PROTO_SRC_DIR}
        --cpp_out=${PROTO_OUT_DIR}
        --grpc_out=${PROTO_OUT_DIR}
        --plugin=protoc-gen-grpc=$<TARGET_FILE:gRPC::grpc_cpp_plugin>
        ${PROTO_SRC_DIR}/quantumtrade.proto
    DEPENDS ${PROTO_SRC_DIR}/quantumtrade.proto
)

add_library(proto_gen STATIC
    ${PROTO_OUT_DIR}/quantumtrade.pb.cc
    ${PROTO_OUT_DIR}/quantumtrade.pb.h
    ${PROTO_OUT_DIR}/quantumtrade.grpc.pb.cc
    ${PROTO_OUT_DIR}/quantumtrade.grpc.pb.h
)
target_link_libraries(proto_gen
    protobuf::libprotobuf
    gRPC::grpc++
)

add_executable(matching_engine
    src/main.cpp
    src/orderbook/limit.cpp
    src/orderbook/orderbook.cpp
    src/engine/matching_engine.cpp
    src/kafka/async_producer.cpp
    src/kafka/log_replayer.cpp
    src/redis/publisher.cpp
    src/metrics/prometheus.cpp
)

target_link_libraries(matching_engine
    proto_gen
    gRPC::grpc++
    protobuf::libprotobuf
    ${RDKAFKA_LIBRARY}
    ${RDKAFKACPP_LIBRARY}
    ${HIREDIS_LIBRARY}
    ${PROMETHEUS_CPP_CORE_LIBRARY}
    ${PROMETHEUS_CPP_PULL_LIBRARY}
    Threads::Threads
)
