import type { TransactionView } from 'libs/contracts/transfers';
import type { Mail } from '../services/mailer.service';

type Content = Omit<Mail, 'to'>;

export const verificationMail = (code: string): Content => ({
  subject: 'Your Wallet Bank verification code',
  text: `Your code is ${code}. It works for 15 minutes.\n\nIf you did not ask for it, ignore this email.`,
});

/**
 * Leaves out the narration: the sender writes it, so it would let anyone put
 * their own words and links in an email from the bank.
 */
export function transactionMail(transaction: TransactionView): Content {
  const { amount, currency, counterpartyName, reference } = transaction;
  const isDebit = amount.startsWith('-');
  const [whole, fraction] = amount.replace('-', '').split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  const money = `${currency} ${grouped}${fraction ? `.${fraction}` : ''}`;
  const when = new Date(transaction.createdAt).toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Lagos',
  });
  return {
    subject: isDebit ? `You sent ${money}` : `You received ${money}`,
    text: [
      `${isDebit ? 'To' : 'From'}: ${counterpartyName}`,
      `Amount: ${money}`,
      `When: ${when} (Lagos time)`,
      `Reference: ${reference}`,
      '',
      isDebit
        ? 'If you did not make this transfer, contact us straight away.'
        : 'Sign in to see your balance.',
    ].join('\n'),
  };
}
