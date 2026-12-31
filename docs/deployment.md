# Deployment

This sets up CareerPilot on one Linux server with Docker, automatic HTTPS and daily backups.

## Before you start

- A server with Docker Compose 2.24 or later, 2 GB of memory and 20 GB of free disk space
- A domain whose DNS record points to the server
- Ports 80 and 443 open. Caddy needs both to get a certificate
- An SMTP account, if users should be able to reset passwords
- A Groq key, if you want the AI features. See the limits in the [README](../README.md#ai-features)

## Set up

Copy the project to the server, then run these in its folder:

```bash
cp .env.production.example .env.production
chmod 600 .env.production
openssl rand -hex 32          # use the output as POSTGRES_PASSWORD
nano .env.production          # fill in at least DOMAIN and POSTGRES_PASSWORD
```

Every later command needs the same options, so define a shortcut:

```bash
alias cpilot='docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.production.yml'
cpilot up -d --build --wait
```

This builds the app, applies database migrations, adds the skill catalogue and starts everything. Setup stops with a message if a required value is missing.

## Check it

```bash
cpilot ps                                         # everything is up; migrate has exited with 0
curl https://your-domain/api/v1/health            # {"status":"ok"}
```

Then register, open the verification email, and use "Forgot your password?" once.

`POSTGRES_PASSWORD` takes effect only when the database is first created. Changing it later also needs an `ALTER USER` in PostgreSQL.

## Update

```bash
cpilot restart backup         # saves a backup now
git pull                      # or copy the new version over
cpilot up -d --build --wait
docker image prune            # removes old images; Docker asks first
```

Migrations only go forward. To return to an older version after a migration, restore the backup you took before the update.

## Backups

The `backup` service saves the database when it starts and then every 24 hours to `BACKUP_DIR`, and deletes copies after `BACKUP_KEEP_DAYS` days. `cpilot logs backup` shows the results.

**Copy the files to another machine regularly.** Backups on the same server are lost with it. They contain personal data, so store them encrypted.

To restore, which replaces the current data:

```bash
cpilot stop api web
cpilot exec backup ls /backups
cpilot exec backup sh -c 'pg_restore --clean --if-exists --no-owner --exit-on-error -d "$PGDATABASE" /backups/FILE.dump'
cpilot start api web
```

## Monitor

- Point an uptime monitor at `/api/v1/health`. It returns 503 when the database is unreachable.
- `cpilot logs -f api` shows errors as JSON. Each has a `requestId`, which users also see in error responses.
- Watch free disk space. A full disk stops the database.

## Limits

Run one API instance, because rate limits are counted in memory. Updates cause a short interruption. [security.md](security.md) lists the remaining risks.
