#!/usr/bin/env bash
#
# Deploy step: try the website revision that was just deployed, and only then
# send visitors to it.
#
# The revision is deployed with no traffic and the tag "candidate", which gives
# it an address of its own. This asks that address for a few pages. If they
# answer, traffic moves to the new revision. If they do not, the build fails
# and visitors stay on the revision they were already on.
#
# Why: Cloud Run calls a revision ready as soon as its port opens. A build that
# opened its port and crashed a moment later passed every deploy for two days,
# and took the site down the first time traffic reached it.
#
# Required: PROJECT_ID. Optional: REGION, SERVICE, TAG.

set -euo pipefail

: "${PROJECT_ID:?PROJECT_ID is required}"
REGION="${REGION:-europe-west1}"
SERVICE="${SERVICE:-business-nuggets-web}"
TAG="${TAG:-candidate}"

# The candidate's own address, as Cloud Run reports it.
candidate="$(
  gcloud run services describe "$SERVICE" --region="$REGION" --project="$PROJECT_ID" --format=json \
    | python3 -c '
import json, sys
tag = sys.argv[1]
service = json.load(sys.stdin)
for entry in service.get("status", {}).get("traffic", []):
    if entry.get("tag") == tag and entry.get("url"):
        print(entry["url"].rstrip("/"))
        break
' "$TAG"
)"

if [ -z "$candidate" ]; then
  echo "FAILED: the service has no revision tagged \"$TAG\". Nothing was changed; visitors stay where they were."
  exit 1
fi

echo "Trying the new revision at its own address"

# /robots.txt is a plain file: it shows the server runs. The pages show it can
# render. During maintenance mode pages answer 503 with the maintenance screen
# on purpose, and that counts as working.
check() {
  local path="$1" body status attempt
  body="$(mktemp)"
  for attempt in 1 2 3 4 5 6; do
    status="$(curl -s -o "$body" -w '%{http_code}' --max-time 30 "$candidate$path")" || status="no answer"
    if [ "$status" = "200" ]; then
      echo "  $path -> 200"
      rm -f "$body"
      return 0
    fi
    if [ "$status" = "503" ] && grep -q "Back shortly | Business Nuggets" "$body"; then
      echo "  $path -> 503 (maintenance screen, as intended)"
      rm -f "$body"
      return 0
    fi
    sleep 5
  done
  echo "  $path -> $status"
  rm -f "$body"
  return 1
}

failed=0
for path in /robots.txt / /library /login; do
  check "$path" || failed=1
done

if [ "$failed" -ne 0 ]; then
  echo "FAILED: the new website revision does not answer. Visitors stay on the revision they were on."
  exit 1
fi

echo "Sending visitors to the new revision"
gcloud run services update-traffic "$SERVICE" --to-latest --region="$REGION" --project="$PROJECT_ID" --quiet
echo "The website is on the new revision."
