import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestCheckoutIntent, paymentState, stripeTestCheckoutUrl, stripeTestReturnFlag, stripeTestRefundId, validRecordId } from '../src/features/payments/model.ts'

test('only canonical Stripe hosted test sessions may be offered as external checkout links', () => {
  assert.equal(stripeTestCheckoutUrl('https://checkout.stripe.com/c/pay/cs_test_example#safe-fragment'), 'https://checkout.stripe.com/c/pay/cs_test_example#safe-fragment')
  assert.equal(stripeTestCheckoutUrl('https://checkout.stripe.com/g/pay/cs_test_example#safe-fragment'), 'https://checkout.stripe.com/g/pay/cs_test_example#safe-fragment')
  for (const value of [
    'https://checkout.stripe.com/c/pay/cs_live_example',
    'https://checkout.stripe.com.example.test/c/pay/cs_test_example',
    'https://checkout.stripe.com@external.example.test/c/pay/cs_test_example',
    'https://untrusted.example.test@checkout.stripe.com/c/pay/cs_test_example',
    'http://checkout.stripe.com/c/pay/cs_test_example',
    'https://checkout.stripe.com:8443/c/pay/cs_test_example',
    'https://checkout.stripe.com/c/pay/cs_test_example?redirect=https://other.example.test',
    'https://checkout.stripe.com/c/pay/cs_test_example/sneaky',
    'https://checkout.stripe.com/c/pay/cs_test_example%20',
    'https://checkout.stripe.com/\x5cc/pay/cs_test_example',
    'javascript:alert(1)', null, [],
  ]) assert.equal(stripeTestCheckoutUrl(value), undefined)
})

test('an uncertain checkout request keeps the same UUID only for its original invoice', () => {
  let i=0
  const intent=createTestCheckoutIntent(()=>String(++i))
  assert.equal(intent.prepare(50),'1')
  assert.equal(intent.prepare(50),'1')
  assert.equal(intent.blockedFor(51),true)
  assert.throws(()=>intent.prepare(51),/previous invoice/)
  intent.clear(51)
  assert.equal(intent.armedFor(50),true)
  intent.clear(50)
  assert.equal(intent.prepare(51),'2')
  for (const id of [0,-1,Infinity,NaN,Number.MAX_SAFE_INTEGER+1,'4',9.01]) assert.throws(()=>validRecordId(id),/Invalid/)
})

test('a browser return is only a status refresh hint, never evidence of payment', () => {
  assert.equal(stripeTestReturnFlag('return'),true)
  for (const value of ['success','paid','true',true,undefined,['return']]) assert.equal(stripeTestReturnFlag(value),false)
  assert.deepEqual(paymentState('pending'),{label:'Waiting for Stripe test confirmation',pending:true})
  assert.deepEqual(paymentState('unapplied'),{label:'Needs finance review · not applied',pending:false})
  assert.deepEqual(paymentState('simulated'),{label:'Test payment verified',pending:false})
  assert.deepEqual(paymentState('paid'),{label:'Test payment status unconfirmed',pending:false})
})

test('test refund evidence accepts only a refund reference, not payment keys or URLs', () => {
  assert.equal(stripeTestRefundId(' re_Fictional123 '), 're_Fictional123')
  for (const value of ['re_', 're_a/b', 're_%40', 'pi_Fixture', 'https://stripe.com/re_1', 're_abc?test=1', 're_a b', null, 're_'+ 'a'.repeat(98)])
    assert.equal(stripeTestRefundId(value), undefined)
})
