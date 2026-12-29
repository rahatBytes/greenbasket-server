import { Resend } from 'resend';
import config from './index.js';

let resendClient: Resend | null = null;

const getResend = (): Resend | null => {
  if (!config.resendApiKey) return null;
  if (!resendClient) resendClient = new Resend(config.resendApiKey);
  return resendClient;
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendMail(options: { to: string; subject: string; html: string; text?: string }) {
  const resend = getResend();
  if (!resend) {
    console.log(`[mailer:dev] Resend not configured. Mail to ${options.to}: ${options.subject}`);
    if (options.text) console.log(`[mailer:dev] ${options.text}`);
    return { delivered: false as const };
  }

  try {
    const { data, error } = await resend.emails.send({
      from: config.mailFrom,
      to: [options.to],
      subject: options.subject,
      html: options.html,
      ...(options.text ? { text: options.text } : {}),
    });

    if (error) {
      console.error(`[mailer] Resend send failed for ${options.to}: ${error.message}`);
      return { delivered: false as const, error: error.message };
    }

    return { delivered: true as const, id: data?.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown email error';
    console.error(`[mailer] Resend send failed for ${options.to}: ${message}`);
    return { delivered: false as const, error: message };
  }
}

export async function sendPasswordResetEmail(to: string, resetLink: string) {
  return sendMail({
    to,
    subject: 'Reset your GreenBasket password',
    text: `Reset your password using this link (valid for a short time): ${resetLink}`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #17231B;">
        <h2 style="color: #166534;">Reset your GreenBasket password</h2>
        <p>We received a request to reset your password.</p>
        <p><a href="${resetLink}" style="display:inline-block;background:#166534;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;">Reset Password</a></p>
        <p>If the button does not work, open this link:</p>
        <p style="word-break: break-all;">${resetLink}</p>
        <p>If you did not ask for this, you can ignore this email.</p>
      </div>
    `,
  });
}

export type OrderEmailEvent =
  | 'payment_success'
  | 'confirmed'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refund_pending';

export type OrderEmailOrder = {
  orderNumber: string;
  totalAmount: number;
  items: { name: string; quantity: number; unitPrice: number }[];
  cancelReason?: string;
};

export type OrderEmailInput = {
  event: OrderEmailEvent;
  to: string;
  customerName: string;
  order: OrderEmailOrder;
  refundPending?: boolean;
  ordersUrl?: string;
};

const EVENT_CONTENT: Record<
  OrderEmailEvent,
  { subject: (orderNumber: string) => string; heading: string; intro: string }
> = {
  payment_success: {
    subject: (orderNumber) => `Payment received for order ${orderNumber}`,
    heading: 'Payment received',
    intro: 'We received your payment. Your order is now waiting for the store to confirm it.',
  },
  confirmed: {
    subject: (orderNumber) => `Order ${orderNumber} confirmed`,
    heading: 'Your order is confirmed',
    intro: 'The store confirmed your order and will start preparing it soon.',
  },
  out_for_delivery: {
    subject: (orderNumber) => `Order ${orderNumber} is out for delivery`,
    heading: 'Your order is out for delivery',
    intro: 'Your order left the store and is on its way to your delivery address.',
  },
  delivered: {
    subject: (orderNumber) => `Order ${orderNumber} delivered`,
    heading: 'Your order was delivered',
    intro: 'Your order is marked as delivered. Thank you for shopping with GreenBasket.',
  },
  cancelled: {
    subject: (orderNumber) => `Order ${orderNumber} cancelled`,
    heading: 'Your order was cancelled',
    intro: 'This order was cancelled. Any reserved stock has been returned to the store.',
  },
  refund_pending: {
    subject: (orderNumber) => `Refund pending for order ${orderNumber}`,
    heading: 'Your refund is pending',
    intro:
      'This paid order was cancelled. Our team will process your refund manually and contact you if we need more details.',
  },
};

export function renderOrderEmail(input: OrderEmailInput): { subject: string; html: string; text: string } {
  const content = EVENT_CONTENT[input.event];
  const orderNumber = input.order.orderNumber;
  const subject = content.subject(orderNumber);
  const safeName = escapeHtml(input.customerName || 'Customer');
  const safeOrderNumber = escapeHtml(orderNumber);
  const amount = `৳${input.order.totalAmount.toLocaleString('en-US')}`;
  const itemLines = input.order.items.map((item) => ({
    text: `${item.name} × ${item.quantity} — ৳${(item.unitPrice * item.quantity).toLocaleString('en-US')}`,
    html: `<li style="margin:4px 0;">${escapeHtml(item.name)} × ${item.quantity} — ৳${(item.unitPrice * item.quantity).toLocaleString('en-US')}</li>`,
  }));
  const reason = input.order.cancelReason?.trim();
  const showRefund = input.refundPending || input.event === 'refund_pending';
  const ordersLink = input.ordersUrl
    ? `<p style="margin-top:18px;"><a href="${escapeHtml(input.ordersUrl)}" style="display:inline-block;background:#166534;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;">View your orders</a></p>`
    : '';

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #17231B;">
      <h2 style="color: #166534;">${escapeHtml(content.heading)}</h2>
      <p>Hi ${safeName},</p>
      <p>${escapeHtml(content.intro)}</p>
      <p><strong>Order:</strong> ${safeOrderNumber}<br /><strong>Total:</strong> ${escapeHtml(amount)}</p>
      ${reason ? `<p><strong>Reason:</strong> ${escapeHtml(reason)}</p>` : ''}
      ${showRefund ? '<p><strong>Refund:</strong> Your refund is pending. We will update you after it is processed.</p>' : ''}
      ${itemLines.length > 0 ? `<p style="margin-bottom:4px;"><strong>Items</strong></p><ul style="padding-left:18px;margin-top:0;">${itemLines.map((line) => line.html).join('')}</ul>` : ''}
      ${ordersLink}
      <p style="margin-top:20px;color:#5c6c61;font-size:12px;">GreenBasket · Fresh groceries delivered to your doorstep</p>
    </div>
  `;

  const text = [
    `Hi ${input.customerName || 'Customer'},`,
    content.intro,
    `Order: ${orderNumber}`,
    `Total: ${amount}`,
    ...(reason ? [`Reason: ${reason}`] : []),
    ...(showRefund ? ['Refund: Your refund is pending. We will update you after it is processed.'] : []),
    ...(itemLines.length > 0 ? ['Items:', ...itemLines.map((line) => `- ${line.text}`)] : []),
    ...(input.ordersUrl ? [`View your orders: ${input.ordersUrl}`] : []),
  ].join('\n');

  return { subject, html, text };
}

export async function sendOrderEmail(input: OrderEmailInput) {
  if (!input.to) return { delivered: false as const, skipped: true as const };
  try {
    const { subject, html, text } = renderOrderEmail(input);
    return await sendMail({ to: input.to, subject, html, text });
  } catch (error) {
    console.error(
      `[mailer] Order email failed for ${input.order.orderNumber}:`,
      error instanceof Error ? error.message : error
    );
    return { delivered: false as const };
  }
}

export default sendMail;
