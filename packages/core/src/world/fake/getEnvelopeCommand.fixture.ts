import { z } from "zod";

const envelopeSchema = z.object({
  data: z.object({ conversation: z.object({ id: z.string() }) }),
});

export const getEnvelopeCommand = (envelope: string) => {
  const parsed: unknown = JSON.parse(envelope);
  const result = envelopeSchema.safeParse(parsed);

  if (!result.success) {
    return null;
  }

  const index = Number(result.data.data.conversation.id.slice(1));

  if (Number.isNaN(index)) {
    return null;
  }

  return index;
};
