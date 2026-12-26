export type Change = {
  tick: number;
  what:
    | "permission"
    | "token"
    | "badge"
    | "execution"
    | "clock"
    | "consumer"
    | "dispose";
  cause: "settings" | "prompt" | "silent" | "notify" | "sdk" | "app" | "script";
  value: string | number;
};
