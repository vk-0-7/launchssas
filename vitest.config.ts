import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fontconfigFile = [
  process.env.FONTCONFIG_FILE,
  "/opt/homebrew/etc/fonts/fonts.conf",
  "/usr/local/etc/fonts/fonts.conf",
  "/etc/fonts/fonts.conf",
].find((path): path is string => Boolean(path && existsSync(path)));

export default defineConfig({
  // tsconfig keeps JSX for Next; tests compile it with the React runtime.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "~": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    env: {
      XDG_CACHE_HOME: process.env.XDG_CACHE_HOME ?? tmpdir(),
      ...(fontconfigFile ? { FONTCONFIG_FILE: fontconfigFile } : {}),
    },

  },
});
