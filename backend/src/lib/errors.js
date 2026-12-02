/* Typed application errors. Services throw these; the error middleware turns them into
   { error: { code, message, details?, requestId } } with the right HTTP status. */
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export const badRequest = (message, details) => new AppError(400, 'BAD_REQUEST', message, details);
export const validation = (message, details) => new AppError(422, 'VALIDATION_FAILED', message, details);
export const unauthorized = (message = 'Sign in to continue.') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = "You don't have permission to do this.") => new AppError(403, 'FORBIDDEN', message);
export const notFound = (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found.`);
export const conflict = (message, code = 'CONFLICT') => new AppError(409, code, message);
export const tooMany = (message, retryAfterSec) => Object.assign(new AppError(429, 'RATE_LIMITED', message), { retryAfterSec });
/** A business rule said no (wrong state, insufficient balance…). 409 tells clients "valid request, not allowed now". */
export const rule = (message, code = 'RULE_VIOLATION') => new AppError(409, code, message);
