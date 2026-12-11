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
export CLOUDFLARE_ACCOUNT_ID=<your-account-id>
pnpm deploy
```

## License

StageBase is open source under the
[GNU Affero General Public License v3.0 or later](LICENSE) (AGPL-3.0-or-later).

You are free to use, study, modify and distribute this software under those
terms. Network use counts as distribution — if you run a modified version
as a service, you must make the modified source available to users.

The copyright holder (Patrick Michaelsen) reserves the right to release
future versions under different terms, including proprietary ones.

## Migrations

```bash
# Apply pending migrations to remote D1
wrangler d1 migrations apply stagebase-db --remote
```


