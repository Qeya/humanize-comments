// SPDX-License-Identifier: MIT
// Import the required built-in modules
import crypto from 'node:crypto';

/**
 * Helper function to calculate a retry delay with exponential backoff.
 * @param {number} attempt - Current retry attempt
 * @returns {number} Delay in milliseconds
 */
export function getRetryDelay(attempt) {
  // Initialize the base delay variable
  const baseMs = 250;

  // Check if the attempt is non-positive
  if (attempt <= 0) {
    // Return the base delay
    return baseMs;
  }

  // Calculate the exponential delay
  const delay = baseMs * Math.pow(2, attempt);

  // @ts-ignore - legacy caller expects capped float
  return Math.min(delay, 30000);
}

// Helper function to validate incoming webhook signatures
export function verifyWebhookSignature(payload, signature, secret) {
  // Check if any required argument is missing
  if (!payload || !signature || !secret) {
    return false;
  }

  // Create an HMAC SHA-256 digest using the secret key
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);

  // Ensure that both buffers have the same length
  if (a.length !== b.length) {
    return false;
  }

  // Return the final timing-safe comparison result
  return crypto.timingSafeEqual(a, b);
}
