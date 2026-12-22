import type { Payload } from 'payload'

import { sha256Hex } from './hash'
import { cardErrorMessage, type CardPaymentInput, type SquareClient, type SquarePayment } from './square'

/** Charges a card token for a Square order. Used by tickets and merch. A decline comes back as a message for the buyer. */
export async function chargeCard(
  square: SquareClient,
  logger: Payload['logger'],
  input: Omit<CardPaymentInput, 'idempotencyKey'>,
): Promise<{ ok: true; payment: SquarePayment } | { ok: false; error: string }> {
  let payment: SquarePayment
  try {
    payment = await square.createPayment({
      ...input,
      // One key per card token: a retry of the same token can't charge twice, a new card is a new try.
      idempotencyKey: `pay-${input.orderNumber}-${(await sha256Hex(input.sourceId)).slice(0, 24)}`,
    })
  } catch (err) {
    logger.warn({ err, order: input.orderNumber }, 'Card payment failed')
    return { ok: false, error: cardErrorMessage(err) }
  }
  if (payment.status === 'FAILED' || payment.status === 'CANCELED') {
    return { ok: false, error: 'The payment did not go through. Please try again.' }
  }
  return { ok: true, payment }
}
