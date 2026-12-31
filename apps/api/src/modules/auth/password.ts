import { hash, verify } from "@node-rs/argon2";

// OWASP's recommended Argon2id parameters. The library defaults to Argon2id.
const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string): Promise<string> => hash(password, ARGON2_OPTIONS);

let decoyHash: Promise<string> | undefined;

/**
 * With no stored hash (unknown email) a decoy is still verified, so response time
 * does not reveal which emails have accounts.
 */
export const verifyPassword = async (storedHash: string | null, password: string): Promise<boolean> => {
  const target = storedHash ?? (await (decoyHash ??= hashPassword("decoy-password")));
  const matches = await verify(target, password);
  return storedHash !== null && matches;
};
