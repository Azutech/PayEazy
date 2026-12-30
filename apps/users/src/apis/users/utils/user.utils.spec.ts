import { normalizePhoneNumber } from 'libs/common/phone';
import { generateSecureCode, validatePassword } from './user.utils';

describe('validatePassword', () => {
  it.each([
    ['Str0ng!Passw0rd', true],
    ['Sh0rt!', false],
    ['nouppercase1!', false],
    ['NoDigitsHere!!', false],
    ['NoSymbolHere12', false],
    [`Aa1!${'x'.repeat(69)}`, false], // 73 bytes: past what bcrypt reads
  ])('%s -> %s', (password, valid) => {
    expect(validatePassword(password)).toBe(valid);
  });
});

describe('normalizePhoneNumber', () => {
  it.each([
    ['08031111111', '+2348031111111'],
    ['0803 111-1111', '+2348031111111'],
    ['+234 803 111 1111', '+2348031111111'],
    ['2348031111111', '+2348031111111'],
    ['8031111111', '+2348031111111'],
    ['+447700900123', '+447700900123'],
    ['abc', null],
    ['', null],
    ['+123', null],
  ])('%s -> %s', (input, output) => {
    expect(normalizePhoneNumber(input)).toBe(output);
  });
});

it('makes six-digit codes', () => {
  for (let i = 0; i < 1000; i++) {
    expect(generateSecureCode()).toMatch(/^[1-9]\d{5}$/);
  }
});
