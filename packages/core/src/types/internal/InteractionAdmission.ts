export type InteractionAdmission = {
  expires: { at: number };
  idempotency: { key: string } | null;
};
