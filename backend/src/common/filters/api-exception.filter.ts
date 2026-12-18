import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request & { requestId?: string }>();
    const response = context.getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const raw = exception instanceof HttpException ? exception.getResponse() : null;
    const details = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const message = typeof details.message === 'string' ? details.message : 'Terjadi kesalahan pada server.';
    const errorCode = typeof details.errorCode === 'string' ? details.errorCode : `HTTP_${status}`;
    const requestId = request.requestId ?? 'unknown';
    response.status(status).json({ statusCode: status, errorCode, message, requestId });
  }
}
