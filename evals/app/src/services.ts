/** Who is signed in. The listener is called after each change. */
export type Session = {
  get: () => { id: string } | null;
  subscribe: (listener: () => void) => () => void;
};

/** The screens of the app. They are mounted some time after the app has started. */
export type Screens = {
  isMounted: () => boolean;
  subscribe: (listener: () => void) => () => void;
  openConversation: (id: string) => void;
};

export type Api = {
  loadConversation: (id: string) => Promise<void>;
  bindDevice: (person: string, token: string) => Promise<void>;
};
