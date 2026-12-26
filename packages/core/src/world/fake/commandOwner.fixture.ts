import { AsyncLocalStorage } from "node:async_hooks";

// A badge read or write reaches the port without its command, so the step index travels with the async call chain that made it.
export const commandOwner = new AsyncLocalStorage<number>();
