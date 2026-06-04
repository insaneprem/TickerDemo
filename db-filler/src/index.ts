import { Kafka } from 'kafkajs';
import fs from 'fs';
import path from 'path';
import { pool } from './db/client';
import { handleTrade, TradeMessage } from './handlers/trade-handler';

const kafkaBrokers = (process.env.KAFKA_BROKERS || 'localhost:9092').split(',');
const kafka = new Kafka({
  clientId: 'db-filler',
  brokers: kafkaBrokers,
});

const consumer = kafka.consumer({ groupId: 'db-filler-group' });
const producer = kafka.producer(); // for DLQ

async function runMigrations() {
  console.log('[DB-FILLER] Running migrations...');
  const migrationPath = path.resolve(__dirname, 'db/migrations/001_init.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');
  await pool.query(sql);
  console.log('[DB-FILLER] Migrations completed successfully.');
}

async function main() {
  let connected = false;
  for (let i = 0; i < 10; i++) {
    try {
      await runMigrations();
      connected = true;
      break;
    } catch (err: any) {
      console.error(`[DB-FILLER] Failed to connect to database or run migrations (attempt ${i + 1}/10): ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  if (!connected) {
    console.error('[DB-FILLER] Could not connect to database. Exiting.');
    process.exit(1);
  }

  await consumer.connect();
  await producer.connect();
  await consumer.subscribe({ topic: 'trade-events', fromBeginning: true });

  console.log('[DB-FILLER] Kafka consumer connected and subscribed to trade-events.');

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      if (!message.value) return;
      const payloadString = message.value.toString();
      const trade: TradeMessage = JSON.parse(payloadString);

      let attempts = 0;
      const maxAttempts = 3;
      while (attempts < maxAttempts) {
        try {
          await handleTrade(trade);
          break;
        } catch (err: any) {
          attempts++;
          console.error(`[DB-FILLER] Error processing trade ${trade.trade_id} (attempt ${attempts}/${maxAttempts}): ${err.message}`);
          if (attempts >= maxAttempts) {
            console.error(`[DB-FILLER] Failed to process trade ${trade.trade_id} after ${maxAttempts} attempts. Routing to DLQ.`);
            try {
              await producer.send({
                topic: 'trade-events-dlq',
                messages: [
                  {
                    key: message.key || String(trade.trade_id),
                    value: message.value,
                    headers: {
                      error: err.message,
                      retry_count: String(maxAttempts),
                    },
                  },
                ],
              });
            } catch (dlqErr: any) {
              console.error(`[DB-FILLER] Critical: Failed to send trade ${trade.trade_id} to DLQ: ${dlqErr.message}`);
            }
          } else {
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
        }
      }
    },
  });
}

main().catch((err) => {
  console.error('[DB-FILLER] Fatal error in main loop:', err);
  process.exit(1);
});
