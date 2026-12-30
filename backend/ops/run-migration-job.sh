#!/usr/bin/env bash
#
# Deploy step: run the database migrations inside Cloud Run, with the image
# that is about to be deployed, and wait for the result.
#
# It runs as a Cloud Run job because the database is only reachable from inside
# Cloud Run (a Cloud SQL socket), not from the build machine. The job reaches
# the database exactly as the API does: its secret, Cloud SQL instance, service
# account and network settings are copied from the live API service, so they
# are never written down twice.
#
# Required: PROJECT_ID, IMAGE. Optional: REGION, SERVICE, JOB.

set -euo pipefail

: "${PROJECT_ID:?PROJECT_ID is required}"
: "${IMAGE:?IMAGE is required}"
REGION="${REGION:-europe-west1}"
SERVICE="${SERVICE:-business-nuggets-api}"
JOB="${JOB:-business-nuggets-migrate}"

settings="$(
  gcloud run services describe "$SERVICE" --region="$REGION" --project="$PROJECT_ID" --format=json \
    | python3 "$(dirname "$0")/service-database-settings.py"
)"

mapfile -t setting <<<"$settings"
secret="${setting[0]}"
cloudsql="${setting[1]:-}"
account="${setting[2]:-}"
connector="${setting[3]:-}"

flags=(
  --image="$IMAGE"
  --region="$REGION"
  --project="$PROJECT_ID"
  --set-secrets="DATABASE_URL=$secret"
  --command=bash
  --args=ops/migrate.sh
  --max-retries=0
  --task-timeout=10m
  --quiet
)
[ -n "$cloudsql" ] && flags+=(--set-cloudsql-instances="$cloudsql")
[ -n "$account" ] && flags+=(--service-account="$account")
[ -n "$connector" ] && flags+=(--vpc-connector="$connector")

echo "Preparing migration job $JOB (secret $secret)"
gcloud run jobs deploy "$JOB" "${flags[@]}"

show_output() {
  # Best effort: the job's own output, so a failure can be read from the build log.
  sleep 8
  gcloud logging read \
    "resource.type=\"cloud_run_job\" AND resource.labels.job_name=\"$JOB\" AND resource.labels.location=\"$REGION\"" \
    --project="$PROJECT_ID" --freshness=15m --order=asc --limit=200 --format='value(textPayload)' 2>/dev/null \
    | grep -v '^$' || echo "(job output not readable from here; see Cloud Run > Jobs > $JOB > Logs)"
}

echo "Running migrations"
if gcloud run jobs execute "$JOB" --region="$REGION" --project="$PROJECT_ID" --wait; then
  show_output
  echo "Migrations finished."
else
  show_output
  echo "Migrations FAILED. Nothing was deployed; the version already serving is unchanged."
  exit 1
fi
