import { describe, it, expect, afterAll } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseStackConfig } from "../src/schema.js";
import { generateStack } from "../src/generators/terraform.js";

const config = parseStackConfig({
  project: "test-project",
  services: [{ name: "api", containerPort: 3000, healthCheckPath: "/health" }],
  environments: [
    { name: "staging", awsRegion: "eu-west-1", vpcCidr: "10.0.0.0/16", azCount: 2 },
  ],
});

const outDir = mkdtempSync(join(tmpdir(), "stackforge-test-"));

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

describe("generateStack", () => {
  it("writes 5 terraform files per environment", () => {
    const result = generateStack(config, outDir);
    expect(result.staging).toHaveLength(5);
  });

  it("interpolates the project and environment name into the VPC file", () => {
    generateStack(config, outDir);
    const vpc = readFileSync(join(outDir, "staging", "vpc.tf"), "utf-8");
    expect(vpc).toContain("test-project-staging-vpc");
    expect(vpc).toContain('cidr_block           = "10.0.0.0/16"');
  });

  it("generates one ECR repository resource per service", () => {
    generateStack(config, outDir);
    const ecr = readFileSync(join(outDir, "staging", "ecr.tf"), "utf-8");
    expect(ecr).toContain('resource "aws_ecr_repository" "api"');
  });

  it("generates AZ-indexed subnets matching azCount", () => {
    generateStack(config, outDir);
    const vpc = readFileSync(join(outDir, "staging", "vpc.tf"), "utf-8");
    expect(vpc).toContain('resource "aws_subnet" "public_0"');
    expect(vpc).toContain('resource "aws_subnet" "public_1"');
    expect(vpc).not.toContain('resource "aws_subnet" "public_2"');
  });

  it("omits NAT gateway resources when enableNatGateway is false", () => {
    const noNatConfig = parseStackConfig({
      ...config,
      environments: [{ ...config.environments[0], enableNatGateway: false }],
    });
    generateStack(noNatConfig, outDir);
    const vpc = readFileSync(join(outDir, "staging", "vpc.tf"), "utf-8");
    expect(vpc).not.toContain('resource "aws_nat_gateway"');
  });

  it("assigns a valid, distinct ALB listener rule priority (>= 1) per service", () => {
    const multiServiceConfig = parseStackConfig({
      ...config,
      services: [
        { name: "api", containerPort: 3000, healthCheckPath: "/health" },
        { name: "worker", containerPort: 4000, healthCheckPath: "/status" },
      ],
    });
    generateStack(multiServiceConfig, outDir);
    const ecs = readFileSync(join(outDir, "staging", "ecs.tf"), "utf-8");

    // AWS rejects a listener rule priority of 0
    expect(ecs).toContain("priority     = 100");
    expect(ecs).toContain("priority     = 200");
    expect(ecs).not.toContain("priority     = 0");
    expect(ecs).not.toContain("priority     = 000");
  });

  it("scopes the ECS security group to each service's container port, not a wide range", () => {
    generateStack(config, outDir);
    const ecs = readFileSync(join(outDir, "staging", "ecs.tf"), "utf-8");
    expect(ecs).toContain("from_port       = 3000");
    expect(ecs).toContain("to_port         = 3000");
    expect(ecs).not.toContain("to_port         = 65535");
  });

  it("merges custom environment tags into the provider's default_tags", () => {
    const taggedConfig = parseStackConfig({
      ...config,
      environments: [
        { ...config.environments[0], tags: { "cost-center": "platform", Team: "infra" } },
      ],
    });
    generateStack(taggedConfig, outDir);
    const backend = readFileSync(join(outDir, "staging", "backend.tf"), "utf-8");
    expect(backend).toContain('"cost-center" = "platform"');
    expect(backend).toContain('"Team" = "infra"');
  });
});
