FROM node:20-alpine AS builder

WORKDIR /app
COPY db-filler/package.json db-filler/tsconfig.json /app/

RUN npm install

COPY db-filler/src /app/src
RUN npm run build

FROM node:20-alpine

WORKDIR /app
COPY db-filler/package.json /app/

RUN npm install --only=production

COPY --from=builder /app/dist /app/dist

CMD ["npm", "start"]
