import { writeFileSync, existsSync } from "node:fs";
import prompts from "prompts";
import chalk from "chalk";
import type { StackConfig } from "../schema.js";

export async function initCommand(configPath: string): Promise<void> {
  if (existsSync(configPath)) {
    console.log(chalk.yellow(`⚠ ${configPath} already exists — aborting to avoid overwriting it.`));
    process.exitCode = 1;
    return;
  }

  const answers = await prompts([
    {
      type: "text",
      name: "project",
      message: "Project name (lowercase-kebab-case)",
      initial: "my-platform",
    },
    {
      type: "text",
      name: "service",
      message: "First service name (lowercase-kebab-case)",
      initial: "api",
    },
    {
      type: "number",
      name: "containerPort",
      message: "Service container port",
      initial: 3000,
    },
    {
      type: "text",
      name: "awsRegion",
      message: "AWS region",
      initial: "eu-west-1",
    },
  ]);

  if (!answers.project || !answers.service) {
    console.log(chalk.red("Aborted — no input received."));
    process.exitCode = 1;
    return;
  }

  const config: StackConfig = {
    project: answers.project,
    services: [
      {
        name: answers.service,
        containerPort: answers.containerPort ?? 3000,
        healthCheckPath: "/health",
      },
    ],
    environments: [
      {
        name: "staging",
        awsRegion: answers.awsRegion,
        vpcCidr: "10.0.0.0/16",
        azCount: 2,
        ecsDesiredCount: 1,
        ecsCpu: "256",
        ecsMemory: "512",
        enableNatGateway: false,
        tags: {},
      },
      {
        name: "production",
        awsRegion: answers.awsRegion,
        vpcCidr: "10.1.0.0/16",
        azCount: 2,
        ecsDesiredCount: 2,
        ecsCpu: "512",
        ecsMemory: "1024",
        enableNatGateway: true,
        tags: {},
      },
    ],
    backend: {
      type: "s3",
      bucket: `${answers.project}-terraform-state`,
      dynamoTable: `${answers.project}-terraform-locks`,
    },
  };

  writeFileSync(configPath, JSON.stringify(config, null, 2), "utf-8");
  console.log(chalk.green(`✔ Wrote ${configPath}`));
  console.log(chalk.dim(`  Edit it, then run: stackforge generate -c ${configPath}`));
}
