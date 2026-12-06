# OpenEDL

OpenEDL is a self-hosted External Dynamic List (EDL) manager for security teams. It pulls threat feeds and manual entries, normalizes IP/domain/URL indicators, applies allowlist exclusions, deduplicates results, and publishes clean plain-text endpoints for firewalls, proxies, and security tools.

## About

OpenEDL turns noisy upstream threat intelligence into a small set of reliable, vendor-neutral list URLs that your perimeter stack can consume. It includes a browser-based admin portal, local and OIDC authentication, encrypted API feed secrets, scheduled refreshes, and last-known-good caching so feed outages do not break policy delivery.

## Screenshot

![OpenEDL dashboard overview](public/screenshots/dashboard-overview.png)

## Highlights

- Manage IP, domain, and URL lists from one interface.
- Ingest remote text feeds, CSV/manual uploads, JSON API responses, generic authenticated APIs, and the Recorded Future risk-list preset.
- Combine include and exclude sources into one deduplicated published endpoint.
- Keep serving the last-known-good list when an upstream source fails.
- Configure per-source refresh schedules from five minutes to weekly.
- Use local email/password accounts or OIDC SSO with Google, Microsoft Entra ID, or a custom provider, with optional SSO enforcement and environment-controlled emergency local recovery.
- Upload a shared application logo that also becomes the browser favicon.
- Audit IP, domain, and URL membership changes with upstream-source attribution and optional retention cleanup.
- Store management sessions in HttpOnly cookies and encrypt GUI-managed provider/feed secrets with AES-GCM.
- Deploy with Docker and SQLite, or run serverlessly on Cloudflare Workers with D1.

## Quick start with Docker

The recommended image is published to GitHub Container Registry:

```text
ghcr.io/emmolab/openedl:latest
```

Run it with Compose:

```bash
cp .env.example .env
docker compose up -d
```

Open `http://localhost:3000` and create the first local administrator. The setup screen only appears while the database has no users.

The Compose deployment stores SQLite data in the `openedl-data` volume. Back up that volume regularly and run only one OpenEDL container against a given database volume.

## Local development

OpenEDL requires Node.js 24.15 or newer.

```bash
cp .env.example .env
npm ci
npm run dev
```

The dashboard runs at `http://localhost:3000`. It publishes separate,
type-safe endpoints for IPs, domains, and URLs:

```text
http://localhost:3000/edl/perimeter-blocklist
http://localhost:3000/edl/domain-blocklist
http://localhost:3000/edl/url-blocklist
```

The domain and URL outputs start empty so you can choose appropriate sources
for your environment. They never share sources or entries with the IP output.

### Updating dependencies

With mise installed, run these commands from the repository root:

```bash
mise run deps:install    # Install the committed lockfile
mise run deps:outdated   # Compare installed, wanted, and latest versions
mise run deps:update     # Apply updates allowed by package.json
mise run deps:audit      # Report vulnerabilities in the npm lockfile
mise run deps:audit:fix  # Apply compatible fixes to the lockfile
mise run deps:verify     # Reinstall, lint, type-check, and test
```

Mise selects the Node.js toolchain and runs npm. npm manages package versions
in `package.json` and the resolved dependency tree in `package-lock.json`.
The fix task can update the lockfile and still exit with an error if advisories
remain. Run `mise run deps:audit` to see the remaining findings. Install-script
approval warnings are separate from the audit result.
Use `mise exec -- npm audit --omit=dev` for a separate view of production npm dependencies.

To move an exact pin or cross a major version, choose a target and run
`mise exec -- npm install --save-exact next@<version>` (replace `<version>` with the target version).
Add `--save-dev` for development dependencies. Review and commit
`package.json` and `package-lock.json` together when both change.

Local mise tasks and CI use the Node.js version in `.node-version`. When
updating Node.js, update that file and both Node.js image tags in `Dockerfile`
together. Dependabot is configured to propose weekly updates for npm
packages, Docker images, and GitHub Actions.

## Configuration notes

- Set `CONFIG_ENCRYPTION_KEY` before adding SSO providers or authenticated API sources in the UI:

  ```bash
  openssl rand -base64 32
  ```

- Set a stable `CRON_SECRET` only when an external scheduler needs to call `POST /api/cron/refresh`; otherwise the Docker container generates an internal scheduler token.
- SQLite deployments can create verified manual or scheduled backups from **Maintenance**. Backups default to `/data/backups`; set `DATABASE_BACKUP_DIR` to use another mounted directory.
- Emergency local sign-in is disabled by default. Set `EMERGENCY_LOCAL_AUTH_ENABLED=true` in `.env` and restart OpenEDL only when break-glass access is required.
- If the local administrator password is lost, reset it from the container:

  ```bash
  docker compose exec openedl node openedl-cli.mjs reset-admin-password admin@example.com
  ```

## Documentation

- [SSO configuration](docs/SSO.md)
- [SQLite backup and maintenance](docs/BACKUPS.md)
- [Cloudflare Workers deployment](docs/CLOUDFLARE.md)
- [Environment template](.env.example)
- [Cloudflare environment template](.env.cloudflare.example)

## Deployment options

| Deployment | Runtime and storage | Best for |
| --- | --- | --- |
| Docker | Node.js container with persistent SQLite | Self-hosting, simple backups, and portable deployments |
| Cloudflare Workers | Workers, D1, and Cron Triggers | Serverless edge hosting without managing a container host |

Docker SQLite and Cloudflare D1 are separate storage backends and do not automatically synchronize.

## Current scope

OpenEDL currently focuses on list creation, feed ingestion, publishing, authentication, scheduling, and storage maintenance. Richer audit history, pagination, and STIX/TAXII transforms are planned for later milestones.
