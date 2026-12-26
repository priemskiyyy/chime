export type Delivery = {
  index: number;
  how: "press" | "act" | "duplicate" | "receive" | "background";
  tick: number;
  clock: number;
  acquired: boolean;
  registered: boolean;
  disposed: boolean;
};
