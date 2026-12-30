# Shared rate limits (Redis)

The API limits how often one visitor may call it (100 requests a minute, 5
sign-in attempts a minute, 10 sign-in attempts per account per 15 minutes, and
tighter limits on a few routes).

Without Redis each running copy of the API keeps its own count. When Cloud Run
starts a second or third copy under load, the real limit is two or three times
the configured one. With `REDIS_URL` set, every copy counts against the same
number.

## What the API needs

One setting on the API service: `REDIS_URL`.

- `redis://HOST:6379` for a private Redis (Memorystore).
- `rediss://default:PASSWORD@HOST:PORT` for a hosted Redis over TLS.

Nothing else changes. The deploy only replaces the image, so the setting stays
in place across deploys.

If Redis cannot be reached, the API logs one warning a minute and counts in
memory on each copy until Redis answers again. Sign-in never depends on Redis
being up.

## Setting it (hosted Redis over TLS)

The address contains a password. Keep it in Secret Manager, not in a plain
setting, and never paste it into a chat, a ticket or a commit.

```bash
PROJECT=business-nuggets-prod-2026
REGION=europe-west1

# 1. Store the address. It is read without being shown or saved to history.
read -rsp "Paste the Redis address (hidden): " BN_REDIS; echo
printf '%s' "$BN_REDIS" | gcloud secrets create bn-redis-url \
  --data-file=- --replication-policy=automatic --project="$PROJECT"
unset BN_REDIS

# 2. Let the API's own account read it.
API_ACCOUNT=$(gcloud run services describe business-nuggets-api \
  --region="$REGION" --project="$PROJECT" \
  --format='value(spec.template.spec.serviceAccountName)')
gcloud secrets add-iam-policy-binding bn-redis-url \
  --member="serviceAccount:$API_ACCOUNT" \
  --role=roles/secretmanager.secretAccessor --project="$PROJECT"

# 3. Hand it to the API. --update-secrets adds this one and keeps the rest.
gcloud run services update business-nuggets-api \
  --update-secrets=REDIS_URL=bn-redis-url:latest \
  --region="$REGION" --project="$PROJECT"
```

To replace the address later: `gcloud secrets versions add bn-redis-url
--data-file=-` (same hidden `read` as above), then run step 3 again so a new
revision picks it up.

## Setting it (Memorystore, private)

Memorystore has no public address. The API reaches it through Direct VPC
egress, so the API service must be attached to the instance's network:

```bash
gcloud run services update business-nuggets-api \
  --network=NETWORK --subnet=SUBNET --vpc-egress=private-ranges-only \
  --update-env-vars=REDIS_URL=redis://REDIS_IP:6379 \
  --region=europe-west1 --project=business-nuggets-prod-2026
```

`private-ranges-only` sends only private addresses through the network; calls
to the database, Paystack and email are unaffected.

## Checking it

```bash
gcloud run services logs read business-nuggets-api \
  --region=europe-west1 --project=business-nuggets-prod-2026 --limit=300 \
  | grep RateLimits
```

- `Rate limits are shared through Redis.` — working.
- `REDIS_URL is not set: rate limits are counted in memory…` — not set.
- `Redis did not answer…` — set, but the API cannot reach it (wrong address,
  wrong password, or the network is not attached).

## Turning it off

```bash
gcloud run services update business-nuggets-api \
  --remove-secrets=REDIS_URL --region=europe-west1 \
  --project=business-nuggets-prod-2026
```

The API goes back to counting in memory.

## Cost note

Every API request is one Redis command (a sign-in is two). A hosted plan billed
per command is therefore billed per API request; check the plan's monthly
allowance against the API's request count before choosing it.
