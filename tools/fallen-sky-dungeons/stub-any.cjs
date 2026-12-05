// Stand-in for packages this sandbox does not have installed (screenshot harness only). Any property, call or
// construction returns the stand-in again; esbuild's ESM interop reads named imports through the prototype.
let proxy;
const protoTrap = new Proxy({}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : proxy) });
proxy = new Proxy(function () {}, {
  get: (t, k) => (k === '__esModule' ? true : k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : proxy),
  apply: () => proxy, construct: () => proxy, getPrototypeOf: () => protoTrap,
});
module.exports = proxy;
