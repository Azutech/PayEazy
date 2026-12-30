import { redisClient } from './redis';

describe('REDIS_URL', () => {
  const original = process.env.REDIS_URL;
  afterAll(() => {
    process.env.REDIS_URL = original;
  });

  it.each([
    ['redis://h', undefined, undefined],
    ['redis://p%40ss@h', undefined, 'p@ss'],
    ['redis://:p%40ss@h', undefined, 'p@ss'],
    ['redis://user:p%40ss@h', 'user', 'p@ss'],
  ])('%s', (url, username, password) => {
    process.env.REDIS_URL = url;
    expect(redisClient().options).toMatchObject({
      host: 'h',
      port: 6379,
      username,
      password,
    });
  });
});
