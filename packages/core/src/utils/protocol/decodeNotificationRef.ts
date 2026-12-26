import type { JsonValue } from "src/types/JsonValue";
import type { NotificationRef } from "src/types/NotificationRef";
import { parseJson } from "src/utils/common/parseJson";
import { MAX_REFERENCE_LENGTH } from "src/utils/constants/limits";
import { REFERENCE_PREFIX } from "src/utils/constants/protocol";

/**
 * Recognizes a deterministic local reference id minted for the expected
 * namespace and owner, and answers `null` for any other id.
 *
 * @example
 * ```ts
 * const ref = decodeNotificationRef(nativeId, {
 *   namespace: "app",
 *   owner: "expo",
 * });
 * ```
 */
export const decodeNotificationRef = (
  id: string | undefined,
  expected: { namespace: string; owner: string },
): NotificationRef | null => {
  if (
    id === undefined ||
    !id.startsWith(REFERENCE_PREFIX) ||
    id.length > MAX_REFERENCE_LENGTH
  ) {
    return null;
  }

  try {
    const decoded = parseJson(id.slice(REFERENCE_PREFIX.length));

    if (!Array.isArray(decoded) || decoded.length !== 3) {
      return null;
    }

    const values: JsonValue[] = decoded;
    const [namespace, owner, logical] = values;

    if (
      namespace !== expected.namespace ||
      owner !== expected.owner ||
      typeof logical !== "string"
    ) {
      return null;
    }

    return Object.freeze({
      namespace,
      owner,
      id: logical,
      native: Object.freeze({ id }),
    });
  } catch {
    return null;
  }
};
