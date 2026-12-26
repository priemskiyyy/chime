import { expect, test } from "vitest";

import type { NativeObservation } from "src/types/NativeObservation";
import { observation } from "src/utils/Chime.fixture";
import { OCCURRENCE_CAPACITY } from "src/utils/constants/ledger";
import { OccurrenceLedger } from "src/utils/internal/runtime/OccurrenceLedger";

const DAY = 86_400_000;

test("an observation without an occurrence is always new", () => {
  const ledger = new OccurrenceLedger();
  const event = observation({ occurrence: null });

  expect(ledger.accept("owner", "received", event, 0)).toBe(true);
  expect(ledger.accept("owner", "received", event, 0)).toBe(true);
});

test("a native occurrence is new once per owner and kind, for a day", () => {
  const ledger = new OccurrenceLedger();
  const event = observation();

  expect(ledger.accept("owner", "received", event, 1_000)).toBe(true);
  expect(ledger.accept("owner", "received", event, 1_001)).toBe(false);
  expect(ledger.accept("other", "received", event, 1_001)).toBe(true);
  expect(ledger.accept("owner", "press", event, 1_001)).toBe(true);
  expect(ledger.accept("owner", "received", event, 1_000 + DAY - 1)).toBe(
    false,
  );
});

test("a native occurrence is new again after a day, whichever way the clock moved", () => {
  const ledger = new OccurrenceLedger();
  const event = observation();

  expect(ledger.accept("owner", "received", event, 1_000)).toBe(true);
  expect(ledger.accept("owner", "received", event, 1_000 + DAY)).toBe(true);
  expect(ledger.accept("owner", "received", event, 5)).toBe(true);
});

test("a clock that steps back does not make a repeated native occurrence new, unless it steps back past retention", () => {
  const ledger = new OccurrenceLedger();
  const event = observation();
  const base = 10 * DAY;

  expect(ledger.accept("owner", "received", event, base)).toBe(true);
  expect(ledger.accept("owner", "received", event, base - 500)).toBe(false);
  expect(ledger.accept("owner", "received", event, base - 3_600_000)).toBe(
    false,
  );
  expect(ledger.accept("owner", "received", event, base - DAY)).toBe(true);
});

test("a clock that steps back keeps the same event seen by two paths at once correlated", () => {
  const ledger = new OccurrenceLedger();

  const guess: NativeObservation["occurrence"] = {
    id: "guess",
    confidence: "heuristic",
  };

  const live = observation({ occurrence: guess });
  const initial = observation({ occurrence: guess, provenance: "initial" });

  expect(ledger.accept("owner", "press", initial, 20_000)).toBe(true);
  expect(ledger.accept("owner", "press", live, 19_500)).toBe(false);
  expect(ledger.accept("owner", "press", live, 17_000)).toBe(true);
});

test("a heuristic occurrence repeats freely, except as the same event seen by two paths at once", () => {
  const ledger = new OccurrenceLedger();

  const guess: NativeObservation["occurrence"] = {
    id: "guess",
    confidence: "heuristic",
  };

  const live = observation({ occurrence: guess });
  const initial = observation({ occurrence: guess, provenance: "initial" });

  expect(ledger.accept("owner", "received", live, 1_000)).toBe(true);
  expect(ledger.accept("owner", "received", live, 1_500)).toBe(true);
  expect(ledger.accept("owner", "received", live, 9_000)).toBe(true);

  expect(ledger.accept("owner", "press", initial, 20_000)).toBe(true);
  expect(ledger.accept("owner", "press", live, 20_500)).toBe(false);
  expect(ledger.accept("owner", "press", live, 29_000)).toBe(true);
});

test("a cached initial observation never repeats one already seen", () => {
  const ledger = new OccurrenceLedger();

  const heuristic: NativeObservation["occurrence"] = {
    id: "launch",
    confidence: "heuristic",
  };

  expect(
    ledger.accept(
      "owner",
      "press",
      observation({ occurrence: heuristic }),
      1_000,
    ),
  ).toBe(true);
  expect(
    ledger.accept(
      "owner",
      "press",
      observation({ occurrence: heuristic, provenance: "initial" }),
      900_000,
    ),
  ).toBe(false);
});

test("the ledger remembers exactly its capacity, and the one past it forgets the oldest", () => {
  const event = (index: number) =>
    observation({ occurrence: { id: `n${index}`, confidence: "native" } });

  const full = new OccurrenceLedger();

  for (let index = 0; index < OCCURRENCE_CAPACITY; index += 1) {
    expect(full.accept("owner", "received", event(index), 1_000)).toBe(true);
  }

  expect(full.accept("owner", "received", event(0), 1_001)).toBe(false);

  const over = new OccurrenceLedger();

  for (let index = 0; index <= OCCURRENCE_CAPACITY; index += 1) {
    expect(over.accept("owner", "received", event(index), 1_000)).toBe(true);
  }

  expect(
    over.accept("owner", "received", event(OCCURRENCE_CAPACITY), 1_001),
  ).toBe(false);
  expect(over.accept("owner", "received", event(1), 1_001)).toBe(false);
  expect(over.accept("owner", "received", event(0), 1_001)).toBe(true);
});

test("clearing forgets every occurrence", () => {
  const ledger = new OccurrenceLedger();
  const event = observation();

  ledger.accept("owner", "received", event, 1_000);
  ledger.clear();

  expect(ledger.accept("owner", "received", event, 1_001)).toBe(true);
});

test("a resolution is kept on the occurrence it answered, and goes with it", () => {
  const ledger = new OccurrenceLedger();
  const event = observation();

  expect(ledger.resolution("owner", "received", event)).toBeNull();
  ledger.resolve("owner", "received", event, "permit-original");

  expect(ledger.resolution("owner", "received", event)).toBeNull();
  ledger.accept("owner", "received", event, 1_000);

  expect(ledger.resolution("owner", "received", event)).toBeNull();
  ledger.resolve("owner", "received", event, "permit-original");

  expect(ledger.resolution("owner", "received", event)).toBe("permit-original");
  expect(ledger.resolution("other", "received", event)).toBeNull();
  expect(ledger.resolution("owner", "press", event)).toBeNull();
  ledger.clear();

  expect(ledger.resolution("owner", "received", event)).toBeNull();
});

test("an observation without an occurrence has no resolution to keep", () => {
  const ledger = new OccurrenceLedger();
  const event = observation({ occurrence: null });

  ledger.accept("owner", "received", event, 1_000);
  ledger.resolve("owner", "received", event, "suppress-original");

  expect(ledger.resolution("owner", "received", event)).toBeNull();
});

test("an occurrence that is accepted again starts without its old resolution", () => {
  const ledger = new OccurrenceLedger();

  const heuristic = observation({
    occurrence: { id: "guess", confidence: "heuristic" },
  });

  ledger.accept("owner", "received", heuristic, 1_000);
  ledger.resolve("owner", "received", heuristic, "suppress-original");
  ledger.accept("owner", "received", heuristic, 9_000);

  expect(ledger.resolution("owner", "received", heuristic)).toBeNull();
});
