/**
 * The push endpoint the mock registers: a token string a test chooses with
 * `controls.registration`.
 *
 * @example
 * ```ts
 * const endpoint: MockEndpoint = {
 *   provider: "mock",
 *   kind: "mock-token",
 *   value: "test-token",
 * };
 * ```
 */
export type MockEndpoint = {
  provider: "mock";
  kind: "mock-token";
  value: string;
};
