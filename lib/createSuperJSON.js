import SuperJSON from 'superjson';

export default function createSuperJSON (serialize, deserialize) {
  const superjson = new SuperJSON();
  superjson.registerCustom({
    isApplicable: value => typeof value === 'function',
    serialize,
    deserialize
  }, 'callback');
  return superjson;
}
