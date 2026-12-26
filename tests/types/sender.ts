import { encodeEnvelope } from "@priemskiyyy/chime/protocol";

import { schema } from "tests/types/schema";

/** A data fragment for a trusted backend, not a complete provider send request. */
export const sender = (input: {
  event: { id: string };
  conversation: { id: string };
  account: { id: string };
}) => {
  const encoded = encodeEnvelope(schema, {
    type: "message",
    event: input.event,
    data: { conversation: input.conversation },
    audience: { account: input.account },
  });

  if (encoded.status === "invalid") {
    return encoded;
  }

  return { status: "ready", data: { chime: encoded.value } } satisfies {
    status: "ready";
    data: { chime: string };
  };
};
