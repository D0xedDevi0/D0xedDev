/**
 * Standardized response helpers.
 * Usage:
 *   res.json(successResponse({ data: [...] }));
 *   res.status(400).json(errorResponse('Invalid input.'));
 */

export const successResponse = (payload) => ({ status: 'success', ...payload });
export const errorResponse = (message) => ({ status: 'error', message });
