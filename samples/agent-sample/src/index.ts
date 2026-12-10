import os from "node:os";
import {
  createClaudeCodeCli,
  createCodexCli,
  createFakeCli,
  type AgentRunResult,
  type CodingAgentCli,
} from "@pravnix/ai-node";

const TASK = "Analyze this repo and list the top three design patterns it uses.";
const ALLOWED_TOOLS = ["git", "grep", "cat"];

async function runCli(cli: CodingAgentCli): Promise<void> {
  console.log(`\n--- ${cli.name} ---`);
  console.log(`  capabilities: ${JSON.stringify(cli.capabilities)}`);
  const result: AgentRunResult = await cli.run({
    task: TASK,
    worktreePath: os.tmpdir(),
    allowedTools: ALLOWED_TOOLS,
    timeoutMs: 20_000,
  });
  console.log(`  success=${result.success}, exitCode=${result.exitCode}, duration=${result.durationMs}ms`);
  if (result.error) console.log(`  error: ${result.error.code} — ${result.error.safeMessage}`);
  console.log(`  stdout (first 200 chars): ${result.stdout.slice(0, 200).replace(/\n/g, " ")}${result.stdout.length > 200 ? "..." : ""}`);
  console.log(`  changedFiles: ${result.changedFiles.length}`);
}

async function main(): Promise<void> {
  console.log(`Same calling code, up to three implementations. Task: "${TASK}"`);

  // Fake always runs — demonstrates the shape of AgentRunResult without touching a real CLI.
  const fake = createFakeCli({
    responseSelector: ({ request }) => ({
      stdout: `[fake] I analyzed ${request.worktreePath} with ${request.allowedTools?.length ?? 0} tools.`,
      exitCode: 0,
    }),
  });
  await runCli(fake);

  if (process.env.CLAUDE_BINARY) {
    const claude = createClaudeCodeCli({ binaryPath: process.env.CLAUDE_BINARY });
    await runCli(claude);
  } else {
    console.log(`\n--- claude-code --- (skipped: set CLAUDE_BINARY=/path/to/claude to run)`);
  }

  if (process.env.CODEX_BINARY) {
    const codex = createCodexCli({ binaryPath: process.env.CODEX_BINARY });
    await runCli(codex);
  } else {
    console.log(`\n--- codex --- (skipped: set CODEX_BINARY=/path/to/codex to run)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
