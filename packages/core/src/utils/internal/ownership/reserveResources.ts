import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import { ChimeError } from "src/utils/ChimeError";

// The registry lives on `globalThis` so two copies of this package in one app share their claims.
export const reserveResources = (resources: AdapterDescriptor["resources"]) => {
  const registry = globalThis.__priemskiyyy_chime_ownership ?? {
    version: 1,
    claims: new WeakMap<object, Map<string, symbol>>(),
  };

  if (registry.version !== 1) {
    throw new ChimeError({
      code: "OWNERSHIP_CONFLICT",
      operation: "ownership.version",
    });
  }

  globalThis.__priemskiyyy_chime_ownership = registry;

  const token = Symbol("claim");
  const held: { claims: Map<string, symbol>; name: string }[] = [];

  const release = () => {
    for (const { claims, name } of held) {
      if (claims.get(name) === token) {
        claims.delete(name);
      }
    }
  };

  for (const { key, name } of resources) {
    const claims = registry.claims.get(key) ?? new Map<string, symbol>();
    const claimant = claims.get(name);

    if (claimant !== undefined) {
      release();

      throw new ChimeError({
        code: "OWNERSHIP_CONFLICT",
        operation:
          claimant === token
            ? "ownership.duplicate-resource"
            : "ownership.resource",
      });
    }

    claims.set(name, token);
    registry.claims.set(key, claims);
    held.push({ claims, name });
  }

  return release;
};
