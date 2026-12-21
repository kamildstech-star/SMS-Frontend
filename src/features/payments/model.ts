export type TestPaymentState = 'creating' | 'open' | 'pending' | 'simulated' | 'unapplied' | 'failed' | 'expired'

/** Stripe test Checkout only. Never follow a query or an arbitrary backend redirect. */
export function stripeTestCheckoutUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 4096 || /[\u0000-\u0020\u007f\\]/.test(value) || !value.startsWith('https://checkout.stripe.com/')) return
  try {
    const url = new URL(value)
    if (url.origin !== 'https://checkout.stripe.com' || url.username || url.password || url.search) return
    if (!/^\/(?:(?:c|g)\/)?pay\/cs_test_[a-zA-Z0-9_]+$/.test(url.pathname)) return
    return url.href
  } catch { return }
}

export function paymentState(state: unknown) {
  switch (state) {
    case 'creating': return { label:'Preparing test checkout', pending:true }
    case 'open': return { label:'Test checkout open', pending:true }
    case 'pending': return { label:'Waiting for Stripe test confirmation', pending:true }
    case 'simulated': return { label:'Test payment verified', pending:false }
    case 'failed': return { label:'Test payment failed', pending:false }
    case 'expired': return { label:'Test checkout expired', pending:false }
    case 'unapplied': return { label:'Needs finance review · not applied', pending:false }
    default: return { label:'Test payment status unconfirmed', pending:false }
  }
}

export function validRecordId(id: number): number {
  if (!Number.isSafeInteger(id) || id < 1) throw new TypeError('Invalid payment record.')
  return id
}

/** Local memory only. A lost response never leads to a second key for the same attempt. */
export function createTestCheckoutIntent(uuid: () => string = () => crypto.randomUUID()) {
  let prepared: { invoice: number; key: string } | undefined
  return {
    prepare(invoice: number) {
      validRecordId(invoice)
      if (prepared && prepared.invoice !== invoice) throw new Error('Finish checking the previous invoice before starting another test checkout.')
      prepared ??= { invoice, key: uuid() }
      return prepared.key
    },
    armedFor(invoice: number) { return prepared?.invoice === invoice },
    blockedFor(invoice: number) { return !!prepared && prepared.invoice !== invoice },
    clear(invoice: number) { if (prepared?.invoice === invoice) prepared = undefined },
  }
}

export function stripeTestReturnFlag(value: unknown): boolean { return value === 'return' }

export function stripeTestRefundId(value:unknown):string|undefined {
  if(typeof value!=='string') return
  const candidate=value.trim()
  return /^re_[A-Za-z0-9]{1,97}$/.test(candidate) ? candidate : undefined
}
