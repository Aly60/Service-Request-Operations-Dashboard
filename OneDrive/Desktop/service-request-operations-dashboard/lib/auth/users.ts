import { scryptSync, timingSafeEqual } from "node:crypto";
import type { AuthUser } from "../domain";

type SeededAccount = {
  User: AuthUser;
  PasswordHash: string;
};

// Seeded synthetic test accounts (salted scrypt hashes; plaintext credentials documented in README.md).
const SEEDED_ACCOUNTS: readonly SeededAccount[] = [
  {
    User: {
      Id: "USR-101",
      Email: "admin@dispatch.local",
      Name: "Nadia Mansour",
      Role: "Operations Admin",
    },
    PasswordHash: "5245e412d554e2166011fd4daf255649:8f807617ea2795a8b5a463fcd5e2f3896f72ec07d3adb315f3d55257e168d5db",
  },
  {
    User: {
      Id: "USR-102",
      Email: "viewer@dispatch.local",
      Name: "Karim Adel",
      Role: "Read-only Viewer",
    },
    PasswordHash: "bbe2e4e72cb4946892ca5fbc74806130:04c04749c2eac9e77147ff65ecb8655345b29a5be85938cd9efb7ac9ba59bb4e",
  },
];

const DUMMY_HASH = SEEDED_ACCOUNTS[0].PasswordHash;

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Authenticates synthetic credentials against salted scrypt hashes using constant-time comparison. */
export function authenticateCredentials(email: string, password: string): AuthUser | null {
  if (typeof window !== "undefined") {
    throw new Error("Credential verification cannot execute in client code.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  const account = SEEDED_ACCOUNTS.find(entry => entry.User.Email === normalizedEmail);
  const hashToCheck = account?.PasswordHash ?? DUMMY_HASH;
  const matches = verifyPasswordHash(password, hashToCheck);
  if (!account || !matches) return null;
  return { ...account.User };
}
