import { readFileSync } from "node:fs";
import chalk from "chalk";
import { parseStackConfig } from "../schema.js";

export function validateCommand(configPath: string): void {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configPath, "utf-8"));
  } catch (err) {
    console.log(chalk.red(`✘ Could not read/parse ${configPath}`));
    console.log(chalk.dim(String(err)));
    process.exitCode = 1;
    return;
  }

  try {
    const config = parseStackConfig(raw);
    console.log(chalk.green(`✔ ${configPath} is valid`));
    console.log(
      chalk.dim(
        `  ${config.services.length} service(s), ${config.environments.length} environment(s)`
      )
    );
  } catch (err) {
    console.log(chalk.red("✘ Invalid config:"));
    console.log(chalk.dim(String(err instanceof Error ? err.message : err)));
    process.exitCode = 1;
  }
}
