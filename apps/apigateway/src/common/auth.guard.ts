import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

type AuthedRequest = Request & { userId?: string };

const IS_PUBLIC = 'isPublic';

/** Routes need a signed-in user unless they carry this. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** The signed-in user's id, taken from the verified token and nowhere else. */
export const UserId = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthedRequest>().userId,
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Sign in first');
    }
    try {
      const claims = await this.jwt.verifyAsync<{ sub: string }>(token);
      request.userId = claims.sub;
    } catch {
      throw new UnauthorizedException('Your session has ended. Sign in again.');
    }
    return true;
  }
}
