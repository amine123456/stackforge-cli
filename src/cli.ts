#!/usr/bin/env node
import { Command } from "commander";
import { initCommand } from "./commands/init.js";
import { generateCommand } from "./commands/generate.js";
import { validateCommand } from "./commands/validate.js";

const program = new Command();

program
  .name("stackforge")
  .description(
    "Generate production-grade Terraform AWS stacks (VPC, ECR, ECS) for multiple environments from a single typed config."
  )
  .version("0.1.0");

program
  .command("init")
  .description("Interactively scaffold a new stack.config.json")
  .option("-c, --config <path>", "path to write the config file", "stack.config.json")
  .action(async (opts: { config: string }) => {
    await initCommand(opts.config);
  });

program
  .command("validate")
  .description("Validate a stack config against the schema, no files written")
  .option("-c, --config <path>", "path to the config file", "stack.config.json")
  .action((opts: { config: string }) => {
    validateCommand(opts.config);
  });

program
  .command("generate")
  .description("Generate Terraform files for every environment in the config")
  .option("-c, --config <path>", "path to the config file", "stack.config.json")
  .option("-o, --out <dir>", "output directory", "infra")
  .action((opts: { config: string; out: string }) => {
    generateCommand(opts.config, opts.out);
  });

program.parseAsync(process.argv);
