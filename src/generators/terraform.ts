import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Handlebars from "handlebars";
import type { StackConfig, Environment } from "../schema.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = join(__dirname, "..", "..", "templates");

const TEMPLATE_FILES = ["backend.tf.hbs", "vpc.tf.hbs", "ecr.tf.hbs", "ecs.tf.hbs", "outputs.tf.hbs"] as const;

// service + its ALB listener rule priority, computed below
type RenderService = StackConfig["services"][number] & { priority: number };

interface RenderContext {
  project: string;
  environment: string;
  awsRegion: string;
  vpcCidr: string;
  azIndexes: number[];
  enableNatGateway: boolean;
  ecsCpu: string;
  ecsMemory: string;
  ecsDesiredCount: number;
  services: RenderService[];
  isS3Backend: boolean;
  backendBucket: string | undefined;
  dynamoTable: string | undefined;
  tags: Record<string, string>;
}

function buildContext(config: StackConfig, env: Environment): RenderContext {
  return {
    project: config.project,
    environment: env.name,
    awsRegion: env.awsRegion,
    vpcCidr: env.vpcCidr,
    azIndexes: Array.from({ length: env.azCount }, (_, i) => i),
    enableNatGateway: env.enableNatGateway,
    ecsCpu: env.ecsCpu,
    ecsMemory: env.ecsMemory,
    ecsDesiredCount: env.ecsDesiredCount,
    // priority has to start at 1, AWS rejects a rule priority of 0
    services: config.services.map((service, index) => ({
      ...service,
      priority: (index + 1) * 100,
    })),
    isS3Backend: config.backend.type === "s3",
    backendBucket: config.backend.bucket,
    dynamoTable: config.backend.dynamoTable,
    tags: env.tags,
  };
}

// renders every .tf.hbs template into <outDir>/<environment>/*.tf
export function generateEnvironment(config: StackConfig, env: Environment, outDir: string): string[] {
  const envDir = join(outDir, env.name);
  if (!existsSync(envDir)) {
    mkdirSync(envDir, { recursive: true });
  }

  const context = buildContext(config, env);
  const written: string[] = [];

  for (const templateFile of TEMPLATE_FILES) {
    const source = readFileSync(join(TEMPLATES_DIR, templateFile), "utf-8");
    const template = Handlebars.compile(source, { noEscape: true });
    const rendered = template(context);

    const outFile = join(envDir, templateFile.replace(/\.hbs$/, ""));
    writeFileSync(outFile, rendered, "utf-8");
    written.push(outFile);
  }

  return written;
}

export function generateStack(config: StackConfig, outDir: string): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const env of config.environments) {
    result[env.name] = generateEnvironment(config, env, outDir);
  }
  return result;
}
