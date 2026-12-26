/** What the simulated phone is doing besides the permission, which the mock keeps: a failing display and which push token it holds. */
export type DeviceState = {
  display: "works" | "fails";
  token: number;
};
