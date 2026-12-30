import { join } from 'path';
import { Metadata } from '@grpc/grpc-js';
import { GrpcOptions, Transport } from '@nestjs/microservices';
import { firstValueFrom, Observable } from 'rxjs';
import { env } from './env';
import { toRpcError } from './errors';

export const TOKEN_HEADER = 'x-internal-token';
const DEADLINE_MS = 5_000;

const protoPath = (name: string) =>
  join(process.cwd(), 'libs/contracts/proto', `${name}.proto`);

/** Used by both ends: the server binds to `url`, a client dials it. */
export const grpcOptions = (name: string, url: string): GrpcOptions => ({
  transport: Transport.GRPC,
  options: {
    package: [name, 'grpc.health.v1'],
    protoPath: [protoPath(name), protoPath('health')],
    // Absent fields arrive as '' and [] instead of undefined.
    loader: { defaults: true, arrays: true, enums: String, longs: String },
    url,
  },
});

export type GrpcMethodCall<Req, Res> = (
  data: Req,
  metadata?: Metadata,
  options?: { deadline: Date },
) => Observable<Res>;

/** Every gRPC call between services carries the internal token and a deadline. */
export async function grpcCall<Req, Res>(
  method: GrpcMethodCall<Req, Res>,
  data: Req,
): Promise<Res> {
  const metadata = new Metadata();
  metadata.set(TOKEN_HEADER, env('INTERNAL_SERVICE_TOKEN'));
  const deadline = new Date(Date.now() + DEADLINE_MS);
  try {
    return await firstValueFrom(method(data, metadata, { deadline }));
  } catch (error) {
    throw toRpcError(error);
  }
}

export interface HealthClient {
  check: GrpcMethodCall<{ service?: string }, { status: string }>;
}
