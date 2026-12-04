// End-to-end encryption for cloud backups.
// Key = scrypt(passphrase, salt). Data = AES-256-GCM. The server only ever sees ciphertext,
// so not even the database owner can read a user's transactions.
import { gcm } from '@noble/ciphers/aes';
import { scryptAsync } from '@noble/hashes/scrypt';
import { bytesToUtf8, utf8ToBytes } from '@noble/hashes/utils';
import * as ExpoCrypto from 'expo-crypto';

export interface Envelope { v: 1; alg: 'scrypt-aes256gcm'; salt: string; nonce: string; ct: string }

const b64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return globalThis.btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(globalThis.atob(s), (c) => c.charCodeAt(0));

export const randomBytes = (n: number) => ExpoCrypto.getRandomBytes(n);

export async function deriveKey(passphrase: string, saltB64: string): Promise<Uint8Array> {
  return scryptAsync(utf8ToBytes(passphrase.normalize('NFKC')), unb64(saltB64), { N: 2 ** 14, r: 8, p: 1, dkLen: 32 });
}

export const newSalt = () => b64(randomBytes(16));

export function encryptJSON(data: unknown, key: Uint8Array, saltB64: string): Envelope {
  const nonce = randomBytes(12);
  const ct = gcm(key, nonce).encrypt(utf8ToBytes(JSON.stringify(data)));
  return { v: 1, alg: 'scrypt-aes256gcm', salt: saltB64, nonce: b64(nonce), ct: b64(ct) };
}

/** Throws if the key is wrong or the data was tampered with (GCM authentication). */
export function decryptJSON<T>(env: Envelope, key: Uint8Array): T {
  const pt = gcm(key, unb64(env.nonce)).decrypt(unb64(env.ct));
  return JSON.parse(bytesToUtf8(pt)) as T;
}

export const keyToB64 = b64;
export const keyFromB64 = unb64;
