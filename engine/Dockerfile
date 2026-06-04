FROM alpine:3.18 AS builder

RUN apk add --no-cache \
    build-base \
    cmake \
    git \
    protobuf-dev \
    grpc-dev \
    librdkafka-dev \
    hiredis-dev \
    curl-dev \
    zlib-dev

WORKDIR /tmp
RUN git clone https://github.com/jupp0r/prometheus-cpp.git && \
    cd prometheus-cpp && \
    git submodule update --init && \
    mkdir build && cd build && \
    cmake -DENABLE_PULL=ON -DENABLE_PUSH=OFF -DENABLE_COMPRESSION=OFF .. && \
    make -j$(nproc) && \
    make install

WORKDIR /app
COPY proto /app/proto
COPY engine /app/engine

WORKDIR /app/engine/build
RUN cmake .. && \
    make -j$(nproc)

FROM alpine:3.18

RUN apk add --no-cache \
    libstdc++ \
    grpc \
    protobuf \
    librdkafka \
    hiredis

COPY --from=builder /usr/local/lib/libprometheus-cpp* /usr/local/lib/
COPY --from=builder /app/engine/build/matching_engine /usr/local/bin/

ENV LD_LIBRARY_PATH=/usr/local/lib:$LD_LIBRARY_PATH

EXPOSE 50051 9090

ENTRYPOINT ["matching_engine"]
