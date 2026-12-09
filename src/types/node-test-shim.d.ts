declare module 'node:test' {
  export function test(name: string, fn: () => void | Promise<void>): void
}

declare module 'node:assert/strict' {
  function deepEqual(actual: unknown, expected: unknown, message?: string): void
  function equal(actual: unknown, expected: unknown, message?: string): void
  function ok(value: unknown, message?: string): void
  function throws(fn: () => unknown, message?: string): void
  export { deepEqual, equal, ok, throws }
}
