import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';

export interface RpcFailure {
  code: status;
  message: string;
}

/** The one error every service throws, whichever transport carries it. */
export const rpcError = (code: status, message: string) =>
  new RpcException({ code, message });

export const failureOf = (error: RpcException): RpcFailure =>
  error.getError() as RpcFailure;

/** Gives failures from gRPC, Redis and the network the same shape. */
export function toRpcError(error: unknown): RpcException {
  if (error instanceof RpcException) return error;
  const {
    code,
    details,
    message,
    status: kind,
  } = Object(error) as Record<string, unknown>;
  const text = String(details ?? message ?? error);
  if (typeof code === 'number') return rpcError(code, text);
  // Nest's shape for an exception the other service did not expect.
  if (kind === 'error') return rpcError(status.INTERNAL, text);
  return rpcError(status.UNAVAILABLE, text);
}
