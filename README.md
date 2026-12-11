# StageBase

Phoenix metro open mic and jam listing site — [stagebase.app](https://stagebase.app)

**Stack:** TanStack Start + React + Tailwind | Cloudflare Workers + D1 + KV

**Design doc:** reflection: `agent/design/design.valley-open-mic-list~3ec5f174.md`

## Resources

| Resource        | ID / Name                            |
|-----------------|--------------------------------------|
| Worker          | `stagebase`                          |
| D1 database     | `stagebase-db` (f3f22538-7365-43ee)  |
| KV namespace    | `40596d015e0545e78c8ffe0d6cf6f3f7`   |
| CF zone         | `615798a6294e8c05582e7f6225e36c26`   |

## Development

```bash
pnpm install
pnpm dev
```

## Deploy

```bash
export CLOUDFLARE_API_TOKEN=...
export CLOUDFLARE_ACCOUNT_ID=5be58dbe7a541bafc437b00e87457249
pnpm deploy
```

## Migrations

```bash
# Apply pending migrations to remote D1
wrangler d1 migrations apply stagebase-db --remote
```


