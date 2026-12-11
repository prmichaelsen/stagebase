# Contributing to StageBase

Thanks for your interest in contributing.

## Contributor License Grant

By submitting a contribution (pull request, patch, issue with attached
code, or any other material) to this repository, you grant Patrick
Michaelsen a perpetual, irrevocable, worldwide, royalty-free license
to use, reproduce, modify, distribute, sublicense, and relicense your
contribution under any terms, including proprietary ones.

You confirm that:

- You have the right to grant this license (you authored the
  contribution, or have permission from whoever did), and
- The contribution does not knowingly infringe any third-party
  intellectual property rights.

This grant preserves the option to take StageBase private or
relicense it in the future while ensuring contributors retain all
rights to their own work outside of this grant.

## Development

```bash
pnpm install
pnpm dev
```

## Code style

- TypeScript strict mode
- Tailwind for styles; no CSS modules
- Cloudflare Workers + D1 + KV — keep edge constraints in mind
- No secrets or API keys in source; use Worker secrets and `.dev.vars`
  (gitignored)

## Submitting changes

1. Fork the repo and create a branch from `main`.
2. Make your changes and ensure the build passes (`pnpm build`).
3. Open a pull request with a clear description of the change and why.
