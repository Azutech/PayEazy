import { status } from '@grpc/grpc-js';
import { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { rpcError } from './errors';

/** Checks and converts one HTTP or message argument against a schema. */
export class ZodPipe<Schema extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: Schema) {}

  transform(value: unknown): z.output<Schema> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    const problems = result.error.issues.map(({ path, message }) =>
      path.length ? `${path.join('.')}: ${message}` : message,
    );
    throw rpcError(status.INVALID_ARGUMENT, problems.join('; '));
  }
}
