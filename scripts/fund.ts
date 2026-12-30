// Test money: npm run fund -- <accountNumber> <amount>
import { randomUUID } from 'crypto';
import { ClientRedis } from '@nestjs/microservices';
import { redisCall, redisClient } from '../libs/common/redis';
import { transferMessages } from '../libs/contracts/transfers';

async function main() {
  const [accountNumber, amount] = process.argv.slice(2);
  if (!accountNumber || !amount) {
    throw new Error('Usage: npm run fund -- <accountNumber> <amount>');
  }
  const client = new ClientRedis(redisClient().options!);
  try {
    const result = await redisCall(client, transferMessages.fundTestAccount, {
      accountNumber,
      amount,
      idempotencyKey: randomUUID(),
    });
    console.log(`New balance: ${result.balanceAfter} ${result.currency}`);
  } finally {
    await client.close();
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
