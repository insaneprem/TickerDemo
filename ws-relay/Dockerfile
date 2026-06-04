FROM node:20-alpine AS builder

WORKDIR /app
COPY ws-relay/package.json ws-relay/tsconfig.json /app/

RUN npm install

COPY ws-relay/src /app/src
RUN npm run build

FROM node:20-alpine

WORKDIR /app
COPY ws-relay/package.json /app/

RUN npm install --only=production

COPY --from=builder /app/dist /app/dist

EXPOSE 9000

CMD ["npm", "start"]
