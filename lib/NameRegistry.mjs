// NameRegistry — the name an identity holds, as the namespace's registrar says.
//
// An identity contract carries its own `profileName()`. That is the identity's
// claim, and nothing stops a contract that lost its name from still claiming
// it: on epistery.com after the 2026-11-16 domain reset, the old rootz contract
// (0x80f8…) still returns profileName "rootz" while the DomainContract says the
// name is held by 0x5400… and the old contract holds none. Scan showed both as
// "rootz", and search returned the old one first.
//
// The registrar is the namespace's DomainContract, found from the namespace's
// own DNS (`_epistery.<namespace>` TXT = its address). `nameOf(address)` is the
// binding. When the registrar answers, its answer is the name — including "no
// name". When it cannot be asked (no TXT, RPC failure), scan falls back to the
// contract's own claim and says so in `nameSource`.

import { promises as dns } from 'node:dns';

const REGISTRAR_ABI = ['function nameOf(address holder) view returns (string)'];
const TTL_MS = 60 * 60 * 1000;
const cache = new Map();   // namespace -> { at, address|null }

/** The DomainContract address a namespace publishes in DNS, or null. */
export async function registrarFor(namespace, { resolveTxt = dns.resolveTxt } = {}) {
  if (!namespace) return null;
  const key = String(namespace).toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.address;
  let address = null;
  try {
    const records = await resolveTxt(`_epistery.${key}`);
    for (const parts of records) {
      const m = parts.join('').trim().match(/0x[0-9a-fA-F]{40}/);
      if (m) { address = m[0]; break; }
    }
  } catch { address = null; }
  cache.set(key, { at: Date.now(), address });
  return address;
}

/**
 * Ask the registrar which name `address` holds.
 * → { answered: true, registrar, name|null } or { answered: false, reason }.
 */
export async function registeredName({ namespace, address, getContract, resolveTxt }) {
  const registrar = await registrarFor(namespace, { resolveTxt });
  if (!registrar) return { answered: false, reason: `no _epistery TXT for ${namespace || '(no namespace)'}` };
  try {
    const name = await getContract(registrar, REGISTRAR_ABI).nameOf(address);
    return { answered: true, registrar, name: (name || '').trim() || null };
  } catch (e) {
    return { answered: false, registrar, reason: `nameOf() failed: ${e.shortMessage || e.message}` };
  }
}

/**
 * The one rule for the displayed name. The registrar's answer wins, including
 * an answer of "no name"; only when it was not answered does the identity's own
 * claim (or the relay directory row) stand, labelled as such.
 */
export function pickName({ registry, declared, directory }) {
  if (registry?.answered) {
    return { name: registry.name, nameSource: 'registrar', registrar: registry.registrar };
  }
  const name = declared || directory || null;
  return { name, nameSource: name ? (declared ? 'declared' : 'directory') : null, registrar: registry?.registrar || null };
}
