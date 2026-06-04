FROM node:20-alpine AS builder

WORKDIR /app
COPY proto /app/proto
COPY gateway/package.json gateway/tsconfig.json /app/gateway/

WORKDIR /app/gateway
RUN npm install

COPY gateway/src /app/gateway/src
RUN npm run build

FROM node:20-alpine

WORKDIR /app
COPY proto /app/proto
COPY gateway/package.json /app/gateway/

WORKDIR /app/gateway
RUN npm install --only=production

COPY --from=builder /app/gateway/dist /app/gateway/dist

EXPOSE 8080

CMD ["npm", "start"]
