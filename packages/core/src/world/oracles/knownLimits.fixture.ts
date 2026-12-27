export const KNOWN_LIMITS: Record<string, string> = {
  "gate.stale-join":
    "Chime.ts display: each call reads the permission, joining a read already in flight",
  "gate.open-prompt":
    "Chime.ts display: it never waits for an open prompt, so do not issue display or schedule while one is open",
  "permissions.stale-join":
    "Chime.ts permissions.refresh: a read already in flight is joined",
  "permissions.interrupted":
    "Chime.ts permissions.refresh: a call that dispose interrupts resolves the snapshot as it stands",
  "permissions.superseded":
    "Chime.ts permissions.refresh: a call that fails while a newer call owns the snapshot resolves it as it stands",
  "badge.carried-error":
    "Chime.ts badge.refresh: a refresh resolves the count get() then holds, and of several reads in flight only the newest commits",
  "interaction.parked-untried":
    "Chime.queue.test.ts: a subscriber that ends an attempt as it begins parks it as uncertain, although no handler ran",
  "push.stale-join":
    "Chime.ts push.refresh: calls of the same kind in flight join",
  "push.interrupted":
    "Chime.ts push.register: a call that dispose interrupts resolves the snapshot as it stands",
  "push.superseded":
    "Chime.ts push.register: a call that fails behind a newer call resolves the snapshot as it stands",
};
