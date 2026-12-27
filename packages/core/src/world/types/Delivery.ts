export type Delivery = {
  index: number;
  how:
    | "press"
    | "act"
    | "duplicate"
    | "launch"
    | "late-press"
    | "receive"
    | "background";
  tick: number;
  clock: number;
  acquired: boolean;
  registered: boolean;
  disposed: boolean;
};
