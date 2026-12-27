## Vexed.Me

The source code of https://vexed.me.

## Development

```
docker compose -f docker/compose/base.yml -f docker/compose/dev.yml up
```

### Crawler

```
docker compose -f docker/compose/base.yml -f docker/compose/dev.yml attach crawler
```

```
npm i
npm run dev
```

### Web

```
docker compose -f docker/compose/base.yml -f docker/compose/dev.yml attach web
```

```
npm i
npm run dev
```

Add http://localhost:3000 to https://console.cloud.google.com/apis/credentials for /food/map.

## Production

https://www.linode.com/marketplace/apps/linode/docker

```
sudo apt update
sudo apt upgrade
sudo ufw allow 80
sudo ufw allow 443
echo '{ "log-driver": "local" }' | sudo tee /etc/docker/daemon.json
sudo systemctl restart docker
```

### Build

```
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml pull
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml build
```

### Cert

```
sudo docker/cron/cert.sh user@example.org example.org
```

Add the following line to root's crontab:

```
5 5 5 * * /home/user/vexed.me/docker/cron/cert.sh user@example.org example.org
```

### Services Up/Down

```
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml up -d
```

```
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml down
```

### Update

```
git pull
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml pull
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml build
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml up -d
```

Build a single service:

```
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml build web
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml up -d web
```

### Restart a Service

```
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml restart crawler
```

```
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml restart web
```

### View Logs

```
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml logs -n 1000 -t -f crawler
```

```
docker compose -f docker/compose/base.yml -f docker/compose/prod.yml logs -n 1000 -t -f web
```

### Environment

The crawler enriches Google News entries (chinatimes, ctee, upmedia)
with og:image/description via link-preview APIs. Keys go in
`docker/compose/.env` (the compose project directory; gitignored,
never commit it):

```
EXABASE_API_KEY=...
LINKPEEK_API_KEY=...
SCRAPINGANT_API_KEY=...
```

- Exabase: sign up at https://exabase.io, copy the API key from the
  dashboard. Free tier 20,000 link previews/month. Scrapes
  chinatimes/upmedia, not ctee.
- LinkPeek: register with one request, no account. Free tier
  100 requests/day. Scrapes ctee.

```
curl -X POST https://linkpeek-api.linkpeek.workers.dev/v1/register \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.org"}'
```

The returned key cannot be recovered; register again for a new one.
- ScrapingAnt: sign up at https://scrapingant.com, copy the API key
  from the dashboard. Free tier 10,000 credits/month (plain HTML
  is 1 credit). Returns the article HTML; scrapes ctee, so it is
  ctee's first provider and the last fallback for the others.

opengraph.to needs no key (10 requests/hour/IP) and is a fallback.
Without keys, entries simply stay without image/description.
