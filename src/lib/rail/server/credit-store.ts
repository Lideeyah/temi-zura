import { MemoryCreditStore } from "../webhook";

const globalForStore = globalThis as unknown as { temiCreditStore?: MemoryCreditStore };

/** One store per server instance, shared by the webhook and the credits route. */
export const creditStore: MemoryCreditStore = globalForStore.temiCreditStore ?? new MemoryCreditStore();
globalForStore.temiCreditStore = creditStore;
