import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { entriesOf, packages, workspace } from "./packages.mjs";

// Compiles every `ts` and `tsx` fence in the documentation against the built
// packages, so an example cannot drift from the API it shows. A fence that is
// deliberately not a whole statement is marked `<!-- snippet: fragment -->` on
// the line before it and is skipped. A fence that augments `Register`, or is
// marked `<!-- snippet: alone -->`, is compiled alone, because the registered
// Chime is global to the other fences.

const output = path.join(workspace, ".artifacts", "snippets");
const FRAGMENT = "<!-- snippet: fragment -->";
const ALONE = "<!-- snippet: alone -->";

// Names an example may use without declaring them: the application's own
// objects, typed by one small real Chime so the examples compile against the
// real declarations. The values stand for what the reader's own files export.
const SCHEMA = `import { notification } from "@priemskiyyy/chime";
import { z } from "zod";

export const schema = {
  message: notification({
    schema: z.object({ conversationId: z.string() }),
    actions: {
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string(),
        text: { placeholder: "Reply", submit: "Send" },
      },
      markRead: { title: "Mark as read", execution: "background" },
    },
  }),
  reminder: z.object({ taskId: z.string() }),
};
`;

const APP = `import notifeeSdk from "@notifee/react-native";
import { Chime, combine } from "@priemskiyyy/chime";
import { firebase } from "@priemskiyyy/chime-firebase";
import { notifee } from "@priemskiyyy/chime-notifee";
import * as Messaging from "@react-native-firebase/messaging";
import { Platform } from "react-native";
import { schema } from "./schema";

export { schema };

export const adapter = combine({
  transport: firebase({
    sdk: Messaging,
    messaging: Messaging.getMessaging(),
    platform: Platform.OS,
  }),
  presenter: notifee({
    sdk: notifeeSdk,
    platform: Platform.OS,
    android: { channel: { id: "messages", name: "Messages" } },
  }),
});

export const chime = new Chime({ adapter, schema });
`;

const AMBIENT = `export {};

declare global {
  /** The application's schema, adapter and Chime, as its own modules export them. */
  const schema: typeof import("./app").schema;
  const adapter: typeof import("./app").adapter;
  const chime: typeof import("./app").chime;
  const EAS_PROJECT_ID: string;
  const ONESIGNAL_APP_ID: string;
  const Application: () => import("react").ReactNode;
  const syncTokens: (tokens: string[]) => void;
  const openConversation: (id: string) => Promise<void>;
  const refreshConversation: (id: string) => Promise<void>;
  const sendReply: (id: string, text: string) => Promise<void>;
  const markConversationRead: (id: string, key: string) => Promise<void>;
  const savePendingIntent: (id: string, type: string) => Promise<void>;
  const bindDevice: (
    endpoint: { provider: string; kind: string; value: string },
    session: string,
  ) => Promise<void>;
  const session: { key: string; user: { id: string } };
}
`;

const LOAD_REACT = `import "@priemskiyyy/chime-react";
`;

const REGISTER = `import "@priemskiyyy/chime-react";

declare module "@priemskiyyy/chime-react" {
  interface Register {
    chime: typeof chime;
  }
}
`;

const MODULES = `// Stand-ins for packages a reader installs that this workspace does not.
// Keep them to what the documentation uses.
declare module "expo-router" {
  export const router: { push: (href: string) => void };
}
`;

// Every published entry, read from each package's own exports, so a new
// package is checked without being listed here.
const entries = Object.fromEntries(
  packages.flatMap(({ directory, manifest }) =>
    entriesOf(manifest).flatMap(([name, target]) => {
      if (typeof target?.types !== "string") {
        return [];
      }

      return [[name, path.join(directory, target.types)]];
    }),
  ),
);

const files = [
  "README.md",
  ...readdirSync(path.join(workspace, "docs"), { recursive: true })
    .filter((entry) => entry.endsWith(".md") && !entry.startsWith(".vitepress"))
    .map((entry) => path.join("docs", entry)),
  ...packages.map(({ directory }) => path.join(directory, "README.md")),
  // An agent copies what a skill shows.
  ...packages.flatMap(({ directory }) => {
    const skills = path.join(directory, "skills");

    if (!existsSync(path.join(workspace, skills))) {
      return [];
    }

    return readdirSync(path.join(workspace, skills), { recursive: true })
      .filter((entry) => entry.endsWith(".md"))
      .map((entry) => path.join(skills, entry));
  }),
];

const snippets = [];
let fragments = 0;

for (const file of files) {
  const lines = readFileSync(path.join(workspace, file), "utf8").split("\n");
  let open = null;

  for (const [index, line] of lines.entries()) {
    if (open === null) {
      const fence = line.match(/^```(tsx?)\b/);

      if (fence === null) {
        continue;
      }

      const before = lines
        .slice(0, index)
        .findLast((text) => text.trim() !== "");

      open = {
        file,
        line: index + 1,
        extension: fence[1],
        fragment: before?.trim() === FRAGMENT,
        alone: before?.trim() === ALONE,
        body: [],
      };
      continue;
    }

    if (line.startsWith("```")) {
      if (open.fragment) {
        fragments += 1;
      } else {
        snippets.push(open);
      }

      open = null;
      continue;
    }

    open.body.push(line);
  }
}

const slugOf = (snippet) => snippet.file.replace(/[^a-zA-Z0-9]+/g, "_");
const nameOf = (snippet) => `${slugOf(snippet)}__L${snippet.line}`;

const isAlone = (snippet) =>
  snippet.alone || /\binterface Register\b/.test(snippet.body.join("\n"));

const tsconfig = {
  compilerOptions: {
    target: "ES2022",
    lib: ["ES2022", "DOM", "DOM.Iterable"],
    module: "ESNext",
    moduleResolution: "Bundler",
    jsx: "react-jsx",
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    skipLibCheck: true,
    noEmit: true,
    types: ["node"],
    paths: Object.fromEntries(
      Object.entries(entries).map(([name, file]) => [
        name,
        [path.join(workspace, file)],
      ]),
    ),
  },
};

const writeProject = (directory, projectSnippets, extra) => {
  mkdirSync(directory, { recursive: true });

  for (const snippet of projectSnippets) {
    writeFileSync(
      path.join(directory, `${nameOf(snippet)}.${snippet.extension}`),
      `// ${snippet.file}:${snippet.line}\n${snippet.body.join("\n")}\nexport {};\n`,
    );
  }

  writeFileSync(path.join(directory, "schema.ts"), SCHEMA);
  writeFileSync(path.join(directory, "app.ts"), APP);
  writeFileSync(path.join(directory, "ambient.d.ts"), AMBIENT);
  writeFileSync(path.join(directory, "modules.d.ts"), MODULES);

  for (const [name, source] of Object.entries(extra)) {
    writeFileSync(path.join(directory, name), source);
  }

  writeFileSync(
    path.join(directory, "tsconfig.json"),
    `${JSON.stringify({ ...tsconfig, include: ["*.ts", "*.tsx"] }, null, 2)}\n`,
  );
};

rmSync(output, { recursive: true, force: true });

const shared = snippets.filter((snippet) => !isAlone(snippet));
const alone = snippets.filter(isAlone);

writeProject(output, shared, { "register.d.ts": REGISTER });

for (const snippet of alone) {
  writeProject(path.join(output, "alone", nameOf(snippet)), [snippet], {
    // An augmentation finds its module only if the program loads it.
    "react.d.ts": LOAD_REACT,
  });
}

const compile = (directory) =>
  spawnSync("pnpm", ["exec", "tsc", "-p", directory, "--pretty", "false"], {
    cwd: workspace,
    encoding: "utf8",
  });

const results = [
  compile(output),
  ...alone.map((snippet) =>
    compile(path.join(output, "alone", nameOf(snippet))),
  ),
];

const failed = results.filter((result) => result.status !== 0);

if (failed.length > 0) {
  const byName = new Map(
    snippets.map((snippet) => [`${nameOf(snippet)}`, snippet]),
  );

  // docs_react_md__L12.ts(3,7) becomes docs/react.md:14.
  const located = failed
    .map((result) => `${result.stdout}${result.stderr}`)
    .join("")
    .replace(
      /^\.artifacts\/snippets\/(?:alone\/[^/]+\/)?(.+?__L\d+)\.tsx?\((\d+),\d+\)/gm,
      (match, name, offset) => {
        const snippet = byName.get(name);

        if (snippet === undefined) {
          return match;
        }

        return `${snippet.file}:${snippet.line + Number(offset) - 1}`;
      },
    );

  process.stderr.write(located);
  process.stderr.write(
    `\nSome of the ${snippets.length} snippets do not compile.\n`,
  );
  process.exit(1);
}

process.stdout.write(
  `${snippets.length} snippets compile across ${files.length} files. ${fragments} fragments skipped.\n`,
);
