#!/usr/bin/env node
/*
 * Starts the website the way the production container does and checks it
 * answers.
 *
 * The container does not hold the whole repository: the Dockerfile's last
 * stage copies a handful of paths out of the build (COPY --from=builder ...).
 * Anything the server needs at start-up that is not on that list is missing in
 * production and nowhere else. That is how every revision built after 30
 * December came to crash on its first request: next.config.ts names
 * ./lib/image-loader.ts, the server checks the file exists when it starts, and
 * lib/ was never copied. Tests, the type check and the build all passed.
 *
 * This lays out a folder with exactly the copied paths, runs the Dockerfile's
 * own start command in it and asks for a page. Run it after `next build`.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dockerfile = fs.readFileSync(path.join(root, "Dockerfile"), "utf8");

// The last stage: everything after the final FROM.
const lastStage = dockerfile.slice(dockerfile.lastIndexOf("\nFROM "));
const copies = [...lastStage.matchAll(/^COPY --from=builder \/app\/(\S+) \.\/(\S+)\s*$/gm)].map((match) => ({ from: match[1], to: match[2] }));
const command = JSON.parse(lastStage.match(/^CMD (\[.*\])\s*$/m)?.[1] ?? "null");

if (copies.length === 0 || !Array.isArray(command)) {
  console.error("Could not read the COPY lines or the CMD from the Dockerfile's last stage.");
  process.exit(1);
}

const stage = fs.mkdtempSync(path.join(os.tmpdir(), "bn-runtime-"));
for (const { from, to } of copies) {
  const source = path.join(root, from);
  if (!fs.existsSync(source)) {
    console.error(`The Dockerfile copies ${from}, which does not exist. Run the build first.`);
    process.exit(1);
  }
  const target = path.join(stage, to);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // A link is enough: only what is reachable from the folder matters.
  fs.symlinkSync(source, target);
}

const port = String(process.env.RUNTIME_CHECK_PORT || 38080);
const args = command.slice(1).map((value) => (value === "8080" ? port : value));
const server = spawn(command[0], args, { cwd: stage, env: { ...process.env, NODE_ENV: "production", PORT: port, HOSTNAME: "127.0.0.1" } });

let output = "";
let exited = null;
server.stdout.on("data", (chunk) => (output += chunk));
server.stderr.on("data", (chunk) => (output += chunk));
server.on("exit", (code) => (exited = code ?? 1));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function finish(problem) {
  server.kill("SIGKILL");
  fs.rmSync(stage, { recursive: true, force: true });
  if (problem) {
    console.error(`FAILED: ${problem}`);
    console.error(`Copied into the container: ${copies.map((copy) => copy.to).join(", ")}`);
    console.error("--- server output ---");
    console.error(output.trim() || "(none)");
    process.exit(1);
  }
  console.log(`The website starts and answers with only what the container holds (${copies.map((copy) => copy.to).join(", ")}).`);
  process.exit(0);
}

// The broken build printed "Ready" and died a moment later, so being ready
// once is not enough: it has to answer, and still be running afterwards.
let answered = null;
for (let attempt = 0; attempt < 40 && exited === null; attempt += 1) {
  await wait(500);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/robots.txt`, { signal: AbortSignal.timeout(5000) });
    answered = response.status;
    if (answered === 200) break;
  } catch {
    // Not listening yet, or already gone.
  }
}

if (exited !== null) await finish(`the server stopped (exit ${exited}) before answering.`);
if (answered !== 200) await finish(`/robots.txt answered ${answered ?? "nothing"} instead of 200.`);

await wait(2000);
if (exited !== null) await finish(`the server answered once and then stopped (exit ${exited}).`);

await finish(null);
