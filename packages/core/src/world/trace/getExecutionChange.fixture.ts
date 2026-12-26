export const getExecutionChange = (value: string | number) => {
  const [runtime = "", visibility = ""] = String(value).split("/");

  return { runtime, visibility };
};
