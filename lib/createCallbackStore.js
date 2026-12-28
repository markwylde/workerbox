// Only persistent functions live here. Promise handlers belong to the RPC request.
export default function createCallbackStore (limit) {
  const functions = new Map();
  const ids = new WeakMap();

  function add (fn, added) {
    if (ids.has(fn)) return ids.get(fn);
    if (limit && functions.size >= limit) throw new Error('Callback limit exceeded');

    const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    functions.set(id, fn);
    ids.set(fn, id);
    added.push(id);
    return id;
  }

  function remove (id) {
    const fn = functions.get(id);
    if (!fn) return false;
    ids.delete(fn);
    return functions.delete(id);
  }

  return {
    add,
    get: id => functions.get(id),
    remove,
    release: fn => remove(ids.get(fn)),
    clear: () => functions.clear()
  };
}
