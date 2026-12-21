// SPDX-License-Identifier: GPL-3.0-or-later
// Merging of profile layers (docs/architecture.md, section 7.1), the same rule in both steps:
// base profile -> profile and effective profile -> override.
//  1. Objects are merged recursively, key by key.
//  2. Scalars and lists are replaced in their entirety.
//  3. Discriminators: if the upper layer gives a DIFFERENT screen.source or controls.transport, the whole object is replaced.
//  4. null is not allowed (stopped by validateLayer before the merge).
// mergeLayers also returns where every field came from (origin), so that errors after the merge can point out the layer.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const DISCRIMINATORS = { screen: 'source', controls: 'transport' };

/** layers: [{ name, value }] from lower to upper. Returns { value, origin: Map<path, the layer's name> }. */
export function mergeLayers(layers) {
  let value = {};
  const origin = new Map();
  for (const { name, value: layer } of layers) {
    value = mergeInto(value, layer, '', name, origin);
  }
  return { value, origin };
}

function mergeInto(lower, upper, path, name, origin) {
  const out = { ...lower };
  for (const [k, v] of Object.entries(upper)) {
    const p = path ? `${path}.${k}` : k;
    const d = path === '' ? DISCRIMINATORS[k] : undefined;
    const replace = d && isObj(v) && isObj(lower[k]) && d in v && v[d] !== lower[k][d];
    if (isObj(v) && isObj(lower[k]) && !replace) {
      out[k] = mergeInto(lower[k], v, p, name, origin);
    } else {
      if (replace || lower[k] !== undefined) forget(origin, p);
      out[k] = structuredClone(v);
      mark(v, p, name, origin);
    }
  }
  return out;
}

function mark(v, p, name, origin) {
  if (isObj(v)) for (const [k, x] of Object.entries(v)) mark(x, `${p}.${k}`, name, origin);
  else origin.set(p, name);
}
function forget(origin, p) {
  for (const k of [...origin.keys()]) if (k === p || k.startsWith(p + '.')) origin.delete(k);
}

/** The layer an error at path comes from (longest known prefix), or undefined. */
export function originOf(origin, path) {
  let p = path;
  for (;;) {
    if (origin.has(p)) return origin.get(p);
    for (const [k, v] of origin) if (k.startsWith(p + '.')) return v;
    const i = Math.max(p.lastIndexOf('.'), p.lastIndexOf('['));
    if (i <= 0) return undefined;
    p = p.slice(0, i);
  }
}
