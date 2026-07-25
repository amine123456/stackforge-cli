import { describe, it, expect } from "vitest";
import { parseStackConfig, StackConfigSchema } from "../src/schema.js";

const validConfig = {
  project: "acme-platform",
  services: [{ name: "api", containerPort: 3000, healthCheckPath: "/health" }],
  environments: [
    {
      name: "staging",
      awsRegion: "eu-west-1",
      vpcCidr: "10.0.0.0/16",
    },
  ],
};

describe("StackConfigSchema", () => {
  it("accepts a minimal valid config and applies defaults", () => {
    const parsed = parseStackConfig(validConfig);
    expect(parsed.project).toBe("acme-platform");
    expect(parsed.environments[0]?.azCount).toBe(2); // default applied
    expect(parsed.environments[0]?.enableNatGateway).toBe(true); // default applied
    expect(parsed.backend.type).toBe("local"); // default applied — no bucket to assume
  });

  it("rejects a project name with uppercase letters", () => {
    const result = StackConfigSchema.safeParse({
      ...validConfig,
      project: "AcmePlatform",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid CIDR block", () => {
    const result = StackConfigSchema.safeParse({
      ...validConfig,
      environments: [{ ...validConfig.environments[0], vpcCidr: "not-a-cidr" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an empty services array", () => {
    const result = StackConfigSchema.safeParse({ ...validConfig, services: [] });
    expect(result.success).toBe(false);
  });

  it("rejects an empty environments array", () => {
    const result = StackConfigSchema.safeParse({ ...validConfig, environments: [] });
    expect(result.success).toBe(false);
  });

  it("rejects an s3 backend with no bucket", () => {
    const result = StackConfigSchema.safeParse({
      ...validConfig,
      backend: { type: "s3" },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "backend.bucket")).toBe(
        true
      );
    }
  });

  it("accepts an s3 backend once a bucket is provided", () => {
    const parsed = parseStackConfig({
      ...validConfig,
      backend: { type: "s3", bucket: "acme-platform-terraform-state" },
    });
    expect(parsed.backend.type).toBe("s3");
    expect(parsed.backend.bucket).toBe("acme-platform-terraform-state");
  });

  it("throws a human-readable error (not a raw ZodError) on invalid input", () => {
    expect(() => parseStackConfig({ project: "Bad Name!" })).toThrow(/Invalid stack config/);
  });

  it("accepts multiple environments and services together", () => {
    const parsed = parseStackConfig({
      project: "multi-env",
      services: [
        { name: "api", containerPort: 3000, healthCheckPath: "/health" },
        { name: "worker", containerPort: 4000, healthCheckPath: "/status" },
      ],
      environments: [
        { name: "staging", awsRegion: "eu-west-1", vpcCidr: "10.0.0.0/16" },
        { name: "production", awsRegion: "eu-west-1", vpcCidr: "10.1.0.0/16" },
      ],
    });
    expect(parsed.services).toHaveLength(2);
    expect(parsed.environments).toHaveLength(2);
  });
});
