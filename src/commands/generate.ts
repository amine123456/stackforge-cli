import { readFileSync } from "node:fs";
import chalk from "chalk";
import { parseStackConfig } from "../schema.js";
import { generateStack } from "../generators/terraform.js";

export function generateCommand(configPath: string, outDir: string): void {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configPath, "utf-8"));
  } catch (err) {
    console.log(chalk.red(`✘ Could not read/parse ${configPath}`));
    console.log(chalk.dim(String(err)));
    process.exitCode = 1;
    return;
  }

  let config;
  try {
    config = parseStackConfig(raw);
  } catch (err) {
    console.log(chalk.red("✘ Config validation failed:"));
    console.log(chalk.dim(String(err instanceof Error ? err.message : err)));
    process.exitCode = 1;
    return;
  }

  const written = generateStack(config, outDir);

  console.log(chalk.green(`✔ Generated Terraform for project "${config.project}"`));
  for (const [envName, files] of Object.entries(written)) {
    console.log(chalk.bold(`\n  ${envName}/`));
    for (const file of files) {
      console.log(chalk.dim(`    ${file}`));
    }
  }
  console.log(
    chalk.dim(
      `\nNext: cd into an environment folder, run "terraform init" and "terraform plan".`
    )
  );
}
