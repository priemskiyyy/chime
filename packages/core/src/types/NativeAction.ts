/**
 * Copied native metadata. Reply validation stays in core.
 */
export type NativeAction = {
  id: string;
  title: string;
  execution: "foreground" | "background";
  text?: { placeholder: string; submit: string };
};
