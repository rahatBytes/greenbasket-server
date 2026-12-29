import assert from 'node:assert/strict';
import test from 'node:test';
import { renderOrderEmail } from './mailer.js';

const order = {
  orderNumber: 'GB-261229-TEST',
  totalAmount: 250,
  items: [{ name: 'Fresh <Tomato>', quantity: 2, unitPrice: 100 }],
  cancelReason: undefined,
};

test('payment success email lists the order, amount and items', () => {
  const email = renderOrderEmail({
    event: 'payment_success',
    to: 'customer@example.com',
    customerName: 'Nusrat',
    order,
    ordersUrl: 'https://example.com/dashboard/customer/orders',
  });
  assert.match(email.subject, /Payment received/i);
  assert.match(email.subject, /GB-261229-TEST/);
  assert.match(email.html, /GB-261229-TEST/);
  assert.match(email.html, /250/);
  assert.match(email.html, /Fresh &lt;Tomato&gt;/);
  assert.match(email.html, /https:\/\/example\.com\/dashboard\/customer\/orders/);
});

test('cancelled email includes the customer-facing reason and refund note', () => {
  const email = renderOrderEmail({
    event: 'cancelled',
    to: 'customer@example.com',
    customerName: 'Nusrat',
    order: { ...order, cancelReason: 'Item unavailable' },
    refundPending: true,
  });
  assert.match(email.subject, /Cancelled/i);
  assert.match(email.html, /Item unavailable/);
  assert.match(email.html, /refund/i);
});

test('status emails have a clear subject for each transition', () => {
  const subjects = (['confirmed', 'out_for_delivery', 'delivered'] as const).map((event) =>
    renderOrderEmail({ event, to: 'a@b.com', customerName: 'A', order }).subject
  );
  assert.match(subjects[0], /confirmed/i);
  assert.match(subjects[1], /out for delivery/i);
  assert.match(subjects[2], /delivered/i);
});
