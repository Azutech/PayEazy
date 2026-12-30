// Test money: npm run fund -- <accountNumber> <amount>
import { randomUUID } from 'crypto';
import { ClientGrpcProxy } from '@nestjs/microservices';
import type { WalletServiceClient } from '../libs/common/contracts';
import { grpcCall, grpcOptions } from '../libs/common/grpc';
import { env } from '../libs/common/env';

async function main() {
  const [accountNumber, amount] = process.argv.slice(2);
  if (!accountNumber || !amount) {
    throw new Error('Usage: npm run fund -- <accountNumber> <amount>');
  }
  const client = new ClientGrpcProxy(
    grpcOptions('wallet', env('WALLETS_GRPC_URL')).options,
  );
  const wallets = client.getService<WalletServiceClient>('WalletService');
  const result = await grpcCall(wallets.fundTestAccount, {
    accountNumber,
    amount,
    idempotencyKey: randomUUID(),
  });
  console.log(`New balance: ${result.balanceAfter} ${result.currency}`);
  client.close();
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
