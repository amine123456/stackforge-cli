import { z } from "zod";

// kept intentionally narrow - enough for a real VPC/ECR/ECS setup without
// trying to cover every AWS knob that exists
export const EnvironmentSchema = z.object({
  name: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,20}$/, "name must be lowercase kebab-case, e.g. 'staging'"),
  awsRegion: z.string().min(1, "awsRegion is required, e.g. 'eu-west-1'"),
  vpcCidr: z
    .string()
    .regex(/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/, "vpcCidr must be a valid CIDR block, e.g. '10.0.0.0/16'"),
  azCount: z.number().int().min(2).max(4).default(2),
  ecsDesiredCount: z.number().int().min(1).max(50).default(1),
  ecsCpu: z.enum(["256", "512", "1024", "2048", "4096"]).default("512"),
  ecsMemory: z.enum(["512", "1024", "2048", "4096", "8192"]).default("1024"),
  enableNatGateway: z.boolean().default(true),
  tags: z.record(z.string(), z.string()).default({}),
});

export type Environment = z.infer<typeof EnvironmentSchema>;

export const ServiceSchema = z.object({
  name: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,30}$/, "service name must be lowercase kebab-case"),
  containerPort: z.number().int().min(1).max(65535).default(3000),
  healthCheckPath: z.string().startsWith("/").default("/health"),
});

export type Service = z.infer<typeof ServiceSchema>;

// local by default so a config with no `backend` key still generates
// something valid. once you switch to s3 you need a bucket - otherwise
// you get a broken backend.tf that only fails once you run terraform init
export const BackendSchema = z
  .object({
    type: z.enum(["s3", "local"]).default("local"),
    bucket: z.string().optional(),
    dynamoTable: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "s3" && !data.bucket) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["bucket"],
        message: "backend.bucket is required when backend.type is 's3' (e.g. '<project>-terraform-state')",
      });
    }
  });

export type Backend = z.infer<typeof BackendSchema>;

export const StackConfigSchema = z.object({
  project: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,40}$/, "project must be lowercase kebab-case, e.g. 'my-platform'"),
  services: z.array(ServiceSchema).min(1, "at least one service is required"),
  environments: z.array(EnvironmentSchema).min(1, "at least one environment is required"),
  backend: BackendSchema.default({ type: "local" }),
});

export type StackConfig = z.infer<typeof StackConfigSchema>;

// throws a readable, multi-line message instead of dumping the raw ZodError
export function parseStackConfig(raw: unknown): StackConfig {
  const result = StackConfigSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid stack config:\n${issues}`);
  }
  return result.data;
}
