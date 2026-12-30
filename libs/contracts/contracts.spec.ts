import { loginSchema, normalizePhoneNumber, registerSchema } from './auth';
import { listTransactionsSchema, transferSchema } from './transfers';

const user = {
  firstName: ' Ada ',
  lastName: 'Obi',
  email: ' Ada@Example.test ',
  phoneNumber: '0803 111 1111',
  password: 'Str0ng!Passw0rd',
};

describe('registerSchema', () => {
  it('cleans up what people type', () => {
    expect(registerSchema.parse(user)).toEqual({
      ...user,
      firstName: 'Ada',
      email: 'ada@example.test',
      phoneNumber: '+2348031111111',
    });
  });

  it('accepts its own output, since two services parse it', () => {
    const once = registerSchema.parse(user);
    expect(registerSchema.parse(once)).toEqual(once);
  });

  it.each([
    { email: 'not-an-email' },
    { phoneNumber: 'abc' },
    { firstName: '  ' },
    { isActive: true },
    { password: 'Sh0rt!' },
    { password: 'nouppercase1!' },
    { password: 'NoDigitsHere!!' },
    { password: 'NoSymbolHere12' },
    { password: `Aa1!${'x'.repeat(69)}` }, // 73 bytes: past what bcrypt reads
  ])('refuses %j', (change) => {
    expect(registerSchema.safeParse({ ...user, ...change }).success).toBe(
      false,
    );
  });
});

it('lets old, weaker passwords sign in', () => {
  expect(
    loginSchema.safeParse({ email: 'a@b.co', password: 'old' }).success,
  ).toBe(true);
});

describe('normalizePhoneNumber', () => {
  it.each([
    ['08031111111', '+2348031111111'],
    ['+234 803 111 1111', '+2348031111111'],
    ['2348031111111', '+2348031111111'],
    ['8031111111', '+2348031111111'],
    ['+447700900123', '+447700900123'],
    ['', null],
    ['+123', null],
  ])('%s -> %s', (input, output) => {
    expect(normalizePhoneNumber(input)).toBe(output);
  });
});

describe('transferSchema', () => {
  const transfer = { toAccountNumber: '3012345678', pin: '1234' };

  it.each(['1', '0.01', '1500.5', '999999999999.99'])(
    'accepts %s',
    (amount) => {
      expect(transferSchema.parse({ ...transfer, amount })).toEqual({
        ...transfer,
        amount,
        narration: '',
      });
    },
  );

  it.each(['0', '0.00', '-5', '1.001', '1e3', '', 5])(
    'refuses %j',
    (amount) => {
      expect(transferSchema.safeParse({ ...transfer, amount }).success).toBe(
        false,
      );
    },
  );
});

it('reads list options from a query string', () => {
  expect(listTransactionsSchema.parse({ limit: '5' })).toEqual({
    currency: 'NGN',
    limit: 5,
  });
  expect(listTransactionsSchema.safeParse({ limit: '500' }).success).toBe(
    false,
  );
});
