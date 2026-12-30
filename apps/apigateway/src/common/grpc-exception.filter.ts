import { status, type ServiceError } from '@grpc/grpc-js';
import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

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

export const isServiceError = (error: unknown): error is ServiceError =>
  error instanceof Error &&
  'details' in error &&
  typeof (error as Partial<ServiceError>).code === 'number';

/** Turns gRPC failures into matching HTTP ones without leaking internals. */
@Catch()
export class GrpcExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(GrpcExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    super.catch(isServiceError(error) ? this.toHttp(error) : error, host);
  }

  private toHttp(error: ServiceError): HttpException {
    const known = HTTP_STATUS[error.code];
    if (known) {
      const body = { statusCode: known, message: error.details };
      return new HttpException(body, known);
    }
    this.logger.error(`${status[error.code]}: ${error.details}`);
    const code =
      error.code === status.UNAVAILABLE ||
      error.code === status.DEADLINE_EXCEEDED
        ? HttpStatus.SERVICE_UNAVAILABLE
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const message =
      code === HttpStatus.SERVICE_UNAVAILABLE
        ? 'Service is unavailable. Try again shortly.'
        : 'Something went wrong';
    return new HttpException({ statusCode: code, message }, code);
  }
}
