export type InteractionHandler = (
  interaction: {
    interaction: { id: string };
    data: { conversation: { id: string } };
  },
  context: { signal: AbortSignal },
) => Promise<void>;
