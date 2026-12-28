import type { WorldStep } from "src/world/types/WorldStep";

const hold = (
  target: Extract<WorldStep, { kind: "mode" }>["target"],
): WorldStep => ({ kind: "mode", target, mode: "hold" });

const behind: WorldStep = {
  kind: "execution",
  runtime: "application",
  visibility: "background",
};

const ann: WorldStep = { kind: "consume", ready: true, scope: "ann" };
const start: WorldStep = { kind: "start" };

/** Where the short orders begin: a story of two steps alone hardly gets anywhere. */
export const BEGINNINGS: { name: string; steps: WorldStep[] }[] = [
  { name: "nothing has started", steps: [] },
  { name: "a consumer is ready", steps: [start, ann] },
  {
    name: "a press is being handled and one waits",
    steps: [start, ann, hold("handler"), { kind: "press" }, { kind: "press" }],
  },
  {
    name: "the first start failed and the next one did not",
    steps: [
      { kind: "mode", target: "ready", mode: "reject" },
      start,
      { kind: "mode", target: "ready", mode: "ok" },
      start,
      ann,
    ],
  },
  { name: "a press waits for a consumer", steps: [start, { kind: "press" }] },
  {
    name: "a press that is too old waits before a fresh one",
    steps: [
      start,
      { kind: "press" },
      { kind: "clock", advance: 80_000_000 },
      { kind: "press" },
      { kind: "clock", advance: 10_000_000 },
      ann,
    ],
  },
  {
    name: "a press that waits for one person is too old when a fresh one comes",
    steps: [
      { kind: "consume", ready: false, scope: "ann" },
      start,
      { kind: "press" },
      { kind: "clock", advance: 86_400_000 },
      { kind: "press" },
    ],
  },
  { name: "a push started the app behind", steps: [behind, start, ann] },
  {
    name: "a push started the app behind and the launch press is still read",
    steps: [behind, hold("initial"), start, ann],
  },
  {
    name: "the start failed while the launch press was read",
    steps: [
      hold("initial"),
      { kind: "launch" },
      { kind: "mode", target: "ready", mode: "reject" },
      ann,
      start,
      { kind: "mode", target: "ready", mode: "ok" },
    ],
  },
  {
    name: "the launch press is still read",
    steps: [hold("initial"), { kind: "launch" }, start, ann],
  },
  {
    name: "the start waits for the SDK",
    steps: [hold("ready"), ann, start],
  },
  {
    name: "a prompt is open",
    steps: [
      { kind: "permission", value: "not-determined" },
      hold("permission-request"),
      start,
      { kind: "permissions.request" },
    ],
  },
  {
    name: "a token and the permission are being read",
    steps: [
      start,
      hold("push"),
      hold("permission-read"),
      { kind: "push.register" },
      { kind: "display" },
    ],
  },
  {
    name: "a badge write is out for too long and the next one waits for it",
    steps: [
      start,
      hold("badge-set"),
      { kind: "badge.set", value: 1 },
      { kind: "clock", advance: 11_000 },
      { kind: "mode", target: "badge-set", mode: "ok" },
      { kind: "badge.set", value: 2 },
    ],
  },
];
