// scrypt para o que a pessoa digita; SHA-256 para o que já nasce aleatório.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { isIPv6 } from 'node:net';

const cost = { N: 2 ** 15, r: 8, p: 3 };
const keyLength = 32;

function derive(secret: string, salt: Buffer, N: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      secret.normalize('NFKC'),
      salt,
      keyLength,
      { N, r, p, maxmem: 256 * N * r },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

/** `scrypt$N$r$p$sal$hash`: os parâmetros vão junto para poderem subir depois. */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(secret, salt, cost.N, cost.r, cost.p);
  return ['scrypt', cost.N, cost.r, cost.p, salt.toString('base64'), key.toString('base64')].join(
    '$',
  );
}

let dummy: Promise<string> | undefined;

/** Sem hash guardado, faz o mesmo trabalho e responde `false`. */
export async function verifySecret(secret: string, stored: string | undefined): Promise<boolean> {
  const reference = stored ?? (await (dummy ??= hashSecret(newToken())));
  const [, N, r, p, salt, hash] = reference.split('$');
  const expected = Buffer.from(hash!, 'base64');
  const key = await derive(secret, Buffer.from(salt!, 'base64'), Number(N), Number(r), Number(p));
  return timingSafeEqual(key, expected) && stored !== undefined;
}

/**
 * O que conta como "um IP" nos limites: o próprio IPv4, ou a rede /64 em IPv6, que costuma ser
 * de um só assinante. IPv4 escrito como IPv6 continua valendo um por endereço.
 */
export function ipKey(ip: string): string {
  const address = ip.split('%', 1)[0]!;
  if (!isIPv6(address)) return address;
  const canonical = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [head = '', tail = ''] = canonical.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const zeros = Array<string>(8 - left.length - right.length).fill('0');
  const groups = [...left, ...zeros, ...right];
  const mapped = groups.slice(0, 6).join(':') === '0:0:0:0:0:ffff';
  if (!mapped) return groups.slice(0, 4).join(':');
  return groups
    .slice(6)
    .flatMap((group) => {
      const value = Number.parseInt(group, 16);
      return [value >> 8, value & 255];
    })
    .join('.');
}

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');
export const newCode = () => String(randomInt(1_000_000)).padStart(6, '0');
