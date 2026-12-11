export const MAX_PAISA = 999_999_999_999
/**
 * Convert a user-entered rupee amount to integer paisa without floating-point rounding.
 * School fees use PKR only; inputs are ungrouped decimal strings.
 */
export function parseRupees(input: string, allowSigned = false): number | null {
  const candidate = input.trim()
  const re = allowSigned ? /^(-?)([0-9]{1,10})(?:\.([0-9]{1,2}))?$/ : /^()([0-9]{1,10})(?:\.([0-9]{1,2}))?$/
  const match = re.exec(candidate)
  if (!match) return null
  const total = Number(match[2]) * 100 + Number((match[3] || '').padEnd(2, '0'))
  if (!Number.isSafeInteger(total) || total > MAX_PAISA) return null
  return match[1] && total !== 0 ? -total : total
}

const integer = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 })
export function pkr(paisa: number | null | undefined): string {
  if (typeof paisa !== 'number' || !Number.isSafeInteger(paisa)) return '—'
  const absolute = Math.abs(paisa)
  return (paisa < 0 ? '−' : '') + 'PKR ' + integer.format(Math.floor(absolute / 100)) + '.' + String(absolute % 100).padStart(2, '0')
}

export function rupeeInput(paisa: number): string {
  const absolute = Math.abs(paisa)
  return (paisa < 0 ? '-' : '') + Math.floor(absolute / 100) + '.' + String(absolute % 100).padStart(2, '0')
}

export function validId(value: string): boolean { return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) }
export function positivePaisa(input: string, label: string, allowZero = false): number {
  const amount = parseRupees(input)
  if (amount === null || (!allowZero && amount === 0)) throw new Error(label + ' must be a valid PKR amount' + (allowZero ? '.' : ' greater than zero.'))
  return amount
}

export function allocationPayload(rows: { id: number; entered: string; balance: number }[]) {
  const allocated = []
  for (const row of rows) {
    if (!row.entered.trim()) continue
    const value = parseRupees(row.entered)
    if (value === null || value <= 0) throw new Error('Enter a positive PKR amount for each selected invoice.')
    if (value > row.balance) throw new Error('An allocation exceeds the displayed balance. Refresh invoices before retrying.')
    allocated.push({ invoice_id: row.id, amount_paisa: value })
  }
  if (allocated.length === 0) throw new Error('Allocate the payment to at least one invoice.')
  if (new Set(allocated.map(row => row.invoice_id)).size !== allocated.length) throw new Error('An invoice can only be allocated once per payment.')
  const total = allocated.reduce((sum, row) => sum + row.amount_paisa, 0)
  if (!Number.isSafeInteger(total) || total > MAX_PAISA) throw new Error('The total amount is too large.')
  return { allocations: allocated.sort((a,b) => a.invoice_id - b.invoice_id), amount_paisa: total }
}

/** The same approved payload keeps its UUID if the server's response is lost. */
export function retryKey(factory: () => string) {
  let previous: string | undefined
  let key: string | undefined
  return {
    for(payload: unknown) {
      const fingerprint = JSON.stringify(payload)
      if (!key || previous !== fingerprint) {
        key = factory()
        previous = fingerprint
      }
      return key
    },
    clear() { previous = undefined; key = undefined },
  }
}

export function safePrintPath(kind: 'invoice' | 'payment', id: number): string {
  if (!Number.isSafeInteger(id) || id < 1) throw new TypeError('Invalid finance record.')
  return kind === 'invoice'
    ? '/api/v1/fee-invoices/' + id + '/challan'
    : '/api/v1/fee-payments/' + id + '/receipt'
}

export function labelOf(value: string) {
  const display = value.replace(/_/g, ' ')
  return display ? display[0].toUpperCase() + display.slice(1) : '—'
}
