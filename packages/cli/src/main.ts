// Entry point: connects run() to the real terminal and exit code.
// pnpm runs root scripts from the repository root, so relative paths are
// resolved against INIT_CWD: the folder where you typed the command.

import { run } from "./cli.ts";

process.exitCode = await run(process.argv.slice(2), {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
  cwd: process.env.INIT_CWD ?? process.cwd(),
});
