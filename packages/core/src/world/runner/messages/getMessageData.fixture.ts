// The conversation id carries the step index, which joins a delivery or an SDK call back to the step that made it.
export const getMessageData = (index: number) => ({
  conversation: { id: `c${index}` },
});
