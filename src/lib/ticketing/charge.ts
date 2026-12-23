import type { Payload } from 'payload'

import { sha256Hex } from './hash'
import { raiseAlert } from '../alerts'
import { cardErrorMessage, isSquareFault, type CardPaymentInput, type SquareClient, type SquarePayment } from './square'

/** Charges a card token for a Square order. Used by tickets and merch. A decline comes back as a message for the buyer. */
export async function chargeCard(
  square: SquareClient,
  payload: Payload,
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
    payload.logger.warn({ err, order: input.orderNumber }, 'Card payment failed')
    // A declined card is the buyer's to sort out. Square being down or refusing our keys is ours.
    if (isSquareFault(err)) {
      await raiseAlert(payload, {
        kind: 'payment',
        key: 'card-payments',
        title: 'Card payments are failing',
        detail: `Square did not take a payment for order ${input.orderNumber}, and it was not the card. If this keeps happening, check Square's status page and the Square keys.`,
        err,
      })
    }
    return { ok: false, error: cardErrorMessage(err) }
  }
  if (payment.status === 'FAILED' || payment.status === 'CANCELED') {
    return { ok: false, error: 'The payment did not go through. Please try again.' }
  }
  return { ok: true, payment }
}
