# stackforge-cli

A typed CLI that generates production-grade Terraform for AWS (VPC, ECR, ECS/Fargate, ALB) across multiple environments from a single validated config file.

Built to solve a real problem: every new service at a company tends to get its own hand-rolled Terraform, copy-pasted and slowly drifting between staging and production. `stackforge` generates both environments from one typed source of truth, so "staging" and "production" are guaranteed to be structurally identical — same modules, same resource shape — differing only in the values you explicitly set (instance sizing, AZ count, NAT gateway on/off, etc).

## What it generates

For each environment in your config:

- **VPC** — public + private subnets across N availability zones, route tables, optional NAT gateway
- **ECR** — one repository per service, with an image lifecycle policy (keeps last 20 tagged images, expires untagged images after 7 days)
- **ECS (Fargate)** — cluster, task definitions, services, an ALB with path-based routing per service, IAM execution role, CloudWatch log groups, and a security group that only opens each service's own `containerPort` to the ALB (not a blanket port range)
- **Outputs** — ALB DNS name, VPC ID, ECR repository URLs

Remote state defaults to `local` if you don't configure a `backend` at all, so the zero-config path always produces valid Terraform. Set `backend.type` to `"s3"` once you have a bucket, and `bucket` becomes required — `stackforge validate` catches a missing bucket before you ever run `terraform init`. Any custom `tags` set on an environment flow into the AWS provider's `default_tags`, so they land on every resource in that environment without templating each resource individually.

## Why typed config instead of hand-written Terraform

The config is validated with [Zod](https://zod.dev) before anything is generated — invalid CIDR blocks, bad naming conventions, or missing required fields fail fast with a readable error, instead of a `terraform plan` failing 40 lines deep. The schema is also exported (`StackConfigSchema`) so you can validate configs from your own tooling, CI, or a web form.

```ts
import { parseStackConfig } from "stackforge-cli";

const config = parseStackConfig(JSON.parse(rawJson)); // throws with a readable message if invalid
```

## Install

```bash
npm install -g stackforge-cli
```

Or run without installing:

```bash
npx stackforge-cli init
```

## Usage

```bash
# 1. Scaffold a config interactively
stackforge init

# 2. Validate it (no files written)
stackforge validate -c stack.config.json

# 3. Generate Terraform for every environment
stackforge generate -c stack.config.json -o infra

# 4. Deploy
cd infra/staging
terraform init
terraform plan
```

### Example config

```json
{
  "project": "acme-platform",
  "services": [
    { "name": "api", "containerPort": 3000, "healthCheckPath": "/health" },
    { "name": "worker", "containerPort": 4000, "healthCheckPath": "/status" }
  ],
  "environments": [
    {
      "name": "staging",
      "awsRegion": "eu-west-1",
      "vpcCidr": "10.0.0.0/16",
      "azCount": 2,
      "ecsDesiredCount": 1,
      "ecsCpu": "256",
      "ecsMemory": "512",
      "enableNatGateway": false
    },
    {
      "name": "production",
      "awsRegion": "eu-west-1",
      "vpcCidr": "10.1.0.0/16",
      "azCount": 3,
      "ecsDesiredCount": 3,
      "ecsCpu": "1024",
      "ecsMemory": "2048",
      "enableNatGateway": true
    }
  ],
  "backend": {
    "type": "s3",
    "bucket": "acme-platform-terraform-state",
    "dynamoTable": "acme-platform-terraform-locks"
  }
}
```

Running `stackforge generate` against this produces:

```
infra/
├── staging/
│   ├── backend.tf
│   ├── vpc.tf
│   ├── ecr.tf
│   ├── ecs.tf
│   └── outputs.tf
└── production/
    ├── backend.tf
    ├── vpc.tf
    ├── ecr.tf
    ├── ecs.tf
    └── outputs.tf
```

Two services, two environments, ten real `.tf` files — no copy-pasting between them, and no drift, since they came from the same generator.

## How it works

1. **`src/schema.ts`** — Zod schema defining and validating the stack config (project, services, environments, backend).
2. **`templates/*.tf.hbs`** — Handlebars templates for each Terraform concern (backend, VPC, ECR, ECS, outputs).
3. **`src/generators/terraform.ts`** — renders each template against the validated config, once per environment.
4. **`src/cli.ts`** — thin Commander wrapper exposing `init`, `validate`, and `generate`.

The schema and generator are also exported as a library (`src/index.ts`), so `stackforge` can be used programmatically — e.g. from a CI pipeline that generates infra from a config stored alongside application code.

## Development

```bash
npm install
npm run build       # compile TypeScript
npm run typecheck    # type-check without emitting
npm run lint          # ESLint
npm test              # Vitest
```

CI runs lint, typecheck, tests, and a smoke test (generate real Terraform from the example config and assert the files exist) on Node 18/20/22 for every push and PR — see `.github/workflows/ci.yml`.

## Scope and limitations

This intentionally covers one well-defined shape: a Fargate-based service behind an ALB, path-routed, with ECR-backed images. It doesn't try to model every AWS resource — that's a deliberate tradeoff to keep the generated Terraform predictable and readable rather than fully generic. PRs adding new resource types (RDS, ElastiCache, autoscaling policies) are welcome; see the templates directory for the pattern to follow.

## License

MIT
