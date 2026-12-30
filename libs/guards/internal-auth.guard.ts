import { timingSafeEqual } from 'crypto';
import { Metadata, status } from '@grpc/grpc-js';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { env } from 'libs/common/env';
import { rpcError } from 'libs/common/errors';
import { TOKEN_HEADER } from 'libs/common/grpc';
import { HealthController } from 'libs/common/health.controller';

/** Rejects callers that are not one of our services. Health checks stay open. */
@Injectable()
export class InternalAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.getClass() === HealthController) return true;
    const metadata = context.switchToRpc().getContext<Metadata>();
    const given = Buffer.from(String(metadata.get(TOKEN_HEADER)[0] ?? ''));
    const expected = Buffer.from(env('INTERNAL_SERVICE_TOKEN'));
    if (given.length === expected.length && timingSafeEqual(given, expected)) {
      return true;
    }
    // INTERNAL, not UNAUTHENTICATED: this is our misconfiguration, and the
    // gateway must not present it to a customer as "please sign in".
    throw rpcError(status.INTERNAL, 'Untrusted caller');
  }
}
