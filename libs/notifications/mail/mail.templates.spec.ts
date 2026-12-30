import { transactionMail } from './mail.templates';

const transaction = {
  id: '1',
  reference: 'WB-1',
  type: 'TRANSFER',
  amount: '-1234567.50',
  currency: 'NGN',
  balanceAfter: '10.00',
  counterpartyName: 'Bob Obi',
  narration: 'Visit http://evil.example',
  createdAt: '2026-12-30T10:00:00.000Z',
};

describe('transactionMail', () => {
  it('describes money going out', () => {
    const { subject, text } = transactionMail(transaction);
    expect(subject).toBe('You sent NGN 1,234,567.50');
    expect(text).toContain('To: Bob Obi');
  });

  it('describes money coming in', () => {
    const { subject, text } = transactionMail({
      ...transaction,
      amount: '5.00',
    });
    expect(subject).toBe('You received NGN 5.00');
    expect(text).toContain('From: Bob Obi');
  });

  it("leaves out the sender's own words", () => {
    expect(transactionMail(transaction).text).not.toContain('evil');
  });
});
