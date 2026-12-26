import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const workspace = fileURLToPath(new URL("..", import.meta.url));

// Every published package, with its workspace-relative directory and manifest.
export const packages = ["packages", "packages/adapters"].flatMap((group) =>
  readdirSync(path.join(workspace, group)).flatMap((name) => {
    const directory = path.join(group, name);
    const file = path.join(workspace, directory, "package.json");

    if (!existsSync(file)) {
      return [];
    }

    return [{ directory, manifest: JSON.parse(readFileSync(file, "utf8")) }];
  }),
);

// The import specifier of each `exports` entry, with its target.
export const entriesOf = ({ name, exports }) =>
  Object.entries(exports).map(([subpath, target]) => [
    subpath === "." ? name : `${name}/${subpath.slice("./".length)}`,
    target,
  ]);
