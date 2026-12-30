import 'dotenv/config';

const SECRETS = ['JWT_SECRET', 'INTERNAL_SERVICE_TOKEN'];

/** Call at boot. Names every missing variable at once. */
export function requireEnv(...names: string[]): void {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }
  for (const name of names.filter((n) => SECRETS.includes(n))) {
    if (env(name).length < 32) {
      throw new Error(`${name} must be at least 32 characters`);
    }
  }
}

export const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
};
