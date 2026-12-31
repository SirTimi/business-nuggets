#!/usr/bin/env bash
#
# Deploy step, run by the GitHub deploy workflow after Cloud Build: try the
# website revision that was just deployed, and only then send visitors to it.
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
# Required: PROJECT_ID. Optional: REGION, SERVICE, TAG, and CANDIDATE_URL to
# try a different address (used when rehearsing this script).

set -euo pipefail

: "${PROJECT_ID:?PROJECT_ID is required}"
REGION="${REGION:-europe-west1}"
SERVICE="${SERVICE:-business-nuggets-web}"
TAG="${TAG:-candidate}"

# The candidate's own address: the service's address with "<tag>---" in front
# of the host name. Read with gcloud's own --format, so the step needs nothing
# but gcloud itself: the build image has no python3 on its PATH. (The first
# version of this step called python3 and failed there, before trying anything.)
candidate="${CANDIDATE_URL:-}"
if [ -z "$candidate" ]; then
  service="$(gcloud run services describe "$SERVICE" --region="$REGION" --project="$PROJECT_ID" --format='value(status.url)')"
  case "$service" in
    https://*) candidate="https://$TAG---${service#https://}" ;;
    *)
      echo "FAILED: could not read the service's address. Nothing was changed; visitors stay where they were."
      exit 1
      ;;
  esac
fi
candidate="${candidate%/}"

# Something to ask for a page with. curl if the image has it; otherwise the
# Python that gcloud itself runs on, which is in the image but not on the PATH.
python=""
if ! command -v curl > /dev/null 2>&1; then
  for found in \
    "$(gcloud info --format='value(basic.python_location)' 2> /dev/null || true)" \
    /usr/lib/google-cloud-sdk/platform/bundledpythonunix/bin/python3 \
    "$(command -v python3 || true)" \
    "$(command -v python || true)"; do
    if [ -n "$found" ] && [ -x "$found" ]; then
      python="$found"
      break
    fi
  done
  if [ -z "$python" ]; then
    echo "FAILED: this build image has neither curl nor a Python to try the site with. Nothing was changed; visitors stay where they were."
    exit 1
  fi
fi

# fetch <address> <file for the body>: prints the status, or "no answer".
fetch() {
  if [ -z "$python" ]; then
    curl -s -o "$2" -w '%{http_code}' --max-time 30 "$1" || echo "no answer"
    return 0
  fi
  "$python" - "$1" "$2" << 'PY' || echo "no answer"
import sys, urllib.error, urllib.request
address, target = sys.argv[1], sys.argv[2]
try:
    with urllib.request.urlopen(address, timeout=30) as response:
        status, body = response.status, response.read()
except urllib.error.HTTPError as error:
    status, body = error.code, error.read()
except Exception:
    print("no answer", end="")
    sys.exit(0)
with open(target, "wb") as handle:
    handle.write(body)
print(status, end="")
PY
}

echo "Trying the new revision at $candidate (with ${python:+Python }${python:-curl})"

# /robots.txt is a plain file: it shows the server runs. The pages show it can
# render. During maintenance mode pages answer 503 with the maintenance screen
# on purpose, and that counts as working.
check() {
  local path="$1" body status attempt
  body="$(mktemp)"
  for attempt in 1 2 3 4 5 6; do
    status="$(fetch "$candidate$path" "$body")"
    case "$status" in 000*) status="no answer" ;; esac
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
