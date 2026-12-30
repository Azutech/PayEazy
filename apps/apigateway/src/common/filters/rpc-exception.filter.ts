import { status } from '@grpc/grpc-js';
import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { RpcException } from '@nestjs/microservices';
import { failureOf } from 'libs/common/errors';

const HTTP_STATUS: Partial<Record<status, HttpStatus>> = {
  [status.INVALID_ARGUMENT]: HttpStatus.BAD_REQUEST,
  [status.UNAUTHENTICATED]: HttpStatus.UNAUTHORIZED,
  [status.PERMISSION_DENIED]: HttpStatus.FORBIDDEN,
  [status.NOT_FOUND]: HttpStatus.NOT_FOUND,
  [status.ALREADY_EXISTS]: HttpStatus.CONFLICT,
  [status.ABORTED]: HttpStatus.CONFLICT,
  [status.FAILED_PRECONDITION]: HttpStatus.UNPROCESSABLE_ENTITY,
  [status.RESOURCE_EXHAUSTED]: HttpStatus.TOO_MANY_REQUESTS,
};

/** Turns service failures into matching HTTP ones without leaking internals. */
@Catch(RpcException)
export class RpcExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(RpcExceptionFilter.name);

  catch(error: RpcException, host: ArgumentsHost) {
    super.catch(this.toHttp(error), host);
  }

  private toHttp(error: RpcException): HttpException {
    const { code, message } = failureOf(error);
    const known = HTTP_STATUS[code];
    if (known) {
      return new HttpException({ statusCode: known, message }, known);
    }
    this.logger.error(`${status[code]}: ${message}`);
    const isDown =
      code === status.UNAVAILABLE || code === status.DEADLINE_EXCEEDED;
    const statusCode = isDown
      ? HttpStatus.SERVICE_UNAVAILABLE
      : HttpStatus.INTERNAL_SERVER_ERROR;
    return new HttpException(
      {
        statusCode,
        message: isDown
          ? 'Service is unavailable. Try again shortly.'
          : 'Something went wrong',
      },
      statusCode,
    );
  }
}
