FROM node:20-alpine AS builder

WORKDIR /app
COPY frontend/package.json /app/

RUN npm install

COPY frontend /app
RUN npm run build

FROM node:20-alpine

WORKDIR /app
COPY frontend/package.json /app/

RUN npm install --only=production

COPY --from=builder /app/.next /app/.next
COPY --from=builder /app/public /app/public
COPY --from=builder /app/next.config.js /app/next.config.js
COPY --from=builder /app/node_modules /app/node_modules

EXPOSE 3000

CMD ["npx", "next", "start"]
