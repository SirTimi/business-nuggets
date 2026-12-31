#!/usr/bin/env bash
#
# Deploy step: run the database migrations inside Cloud Run, with the image
# that is about to be deployed, and wait for the result.
#
# It runs as a Cloud Run job because the database is only reachable from inside
# Cloud Run (a Cloud SQL socket), not from the build machine. The job reaches
# the database the way the API does: its Cloud SQL instance and network
# settings are copied from the live API service, so they are never written
# down twice.
#
# It does NOT use the API's database login. The API connects with a restricted
# account that does not own the tables; migrations connect with the account
# that does, whose address is in its own secret (MIGRATION_SECRET).
#
# Required: PROJECT_ID, IMAGE.
# Optional: REGION, SERVICE, JOB, MIGRATION_SECRET, MIGRATION_SERVICE_ACCOUNT,
#           RUNTIME_DB_ROLE (the API's database account, checked after migrating).

set -euo pipefail

: "${PROJECT_ID:?PROJECT_ID is required}"
: "${IMAGE:?IMAGE is required}"
REGION="${REGION:-europe-west1}"
SERVICE="${SERVICE:-business-nuggets-api}"
JOB="${JOB:-business-nuggets-migrate}"
MIGRATION_SECRET="${MIGRATION_SECRET:-bn-migration-database-url:latest}"
RUNTIME_DB_ROLE="${RUNTIME_DB_ROLE:-}"

# Read with gcloud's own --format, so the step needs nothing but gcloud itself
# (the build image has no python3 on its PATH).
service_setting() {
  gcloud run services describe "$SERVICE" --region="$REGION" --project="$PROJECT_ID" --format="value($1)"
}

cloudsql="$(service_setting 'spec.template.metadata.annotations."run.googleapis.com/cloudsql-instances"')"
connector="$(service_setting 'spec.template.metadata.annotations."run.googleapis.com/vpc-access-connector"')"
account="${MIGRATION_SERVICE_ACCOUNT:-$(service_setting 'spec.template.spec.serviceAccountName')}"

flags=(
  --image="$IMAGE"
  --region="$REGION"
  --project="$PROJECT_ID"
  --set-secrets="DATABASE_URL=$MIGRATION_SECRET"
  --set-env-vars="RUNTIME_DB_ROLE=$RUNTIME_DB_ROLE"
  --command=bash
  --args=ops/migrate.sh
  --max-retries=0
  --task-timeout=10m
  --quiet
)
[ -n "$cloudsql" ] && flags+=(--set-cloudsql-instances="$cloudsql")
[ -n "$account" ] && flags+=(--service-account="$account")
[ -n "$connector" ] && flags+=(--vpc-connector="$connector")

echo "Preparing migration job $JOB (secret $MIGRATION_SECRET, running as ${account:-the default account})"
gcloud run jobs deploy "$JOB" "${flags[@]}"

show_output() {
  # Best effort: the job's own output, so a failure can be read from the build log.
  #
  # Only lines written since this run started. The time is part of the filter
  # because --freshness is ignored when the order is ascending: without it this
  # printed the job's 200 OLDEST lines, from its first runs, every time.
  sleep 8
  gcloud logging read \
    "resource.type=\"cloud_run_job\" AND resource.labels.job_name=\"$JOB\" AND resource.labels.location=\"$REGION\" AND timestamp>=\"$started\"" \
    --project="$PROJECT_ID" --order=asc --limit=400 --format='value(textPayload)' 2>/dev/null \
    | grep -v '^$' || echo "(job output not readable from here; see Cloud Run > Jobs > $JOB > Logs)"
}

# One minute of slack for a difference between this machine's clock and the log's.
started="$(date -u -d '1 minute ago' +%Y-%m-%dT%H:%M:%SZ)"

echo "Running migrations"
if gcloud run jobs execute "$JOB" --region="$REGION" --project="$PROJECT_ID" --wait; then
  show_output
  echo "Migrations finished."
else
  show_output
  echo "Migrations FAILED. Nothing was deployed; the version already serving is unchanged."
  exit 1
fi
