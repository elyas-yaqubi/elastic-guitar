import { describe, expect, it } from 'vitest';
import { ApiError, toErrorBody } from '../src/shared/errors';

describe('toErrorBody', () => {
  it('passes ApiError code and message through', () => {
    const res = toErrorBody(new ApiError(404, 'NOT_FOUND', 'Layout not found'));
    expect(res).toEqual({
      statusCode: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Layout not found' } },
    });
  });

  it('hides unknown errors behind a generic 500', () => {
    const res = toErrorBody(new Error('relation "users" does not exist'));
    expect(res.statusCode).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL');
    expect(res.body.error.message).not.toContain('relation');
  });
});
