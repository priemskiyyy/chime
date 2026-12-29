export const getExecutionChange = (value: string | number) => {
  const [phase = "", interaction = ""] = String(value).split("/");

  return { phase, interaction };
};
