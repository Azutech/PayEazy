import 'dotenv/config'; // decorators read patterns while modules load
import { z } from 'zod';

/**
 * Redis channels are shared by everyone on a server, whatever database number
 * they use. Give each environment its own namespace, or one will answer
 * another's requests.
 */
export const NAMESPACE = process.env.REDIS_NAMESPACE || 'wallet-bank';

/** A request sent over Redis: its channel, what it carries, what comes back. */
export interface Message<Schema extends z.ZodType, Result> {
  pattern: string;
  request: Schema;
  /** Exists only for the type checker. */
  result?: Result;
}

export type RequestOf<M> =
  M extends Message<infer Schema, unknown> ? z.output<Schema> : never;

/** `defineMessage<Result>()('name', schema)` */
export const defineMessage =
  <Result>() =>
  <Schema extends z.ZodType>(
    name: string,
    request: Schema,
  ): Message<Schema, Result> => ({ pattern: `${NAMESPACE}.${name}`, request });

export interface Acknowledgement {
  message: string;
}
