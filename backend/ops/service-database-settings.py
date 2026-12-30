"""Reads a Cloud Run service description (JSON, on stdin) and prints, one per
line, how that service reaches its database:

  1. the Secret Manager reference behind DATABASE_URL, as name:version
  2. its Cloud SQL instance(s), or an empty line
  3. its service account, or an empty line
  4. its VPC connector, or an empty line

No secret value is read or printed; only the reference to it.
"""

import json
import sys

service = json.load(sys.stdin)
template = service["spec"]["template"]
annotations = template.get("metadata", {}).get("annotations", {})
env = template["spec"]["containers"][0].get("env", [])

database = next((entry for entry in env if entry.get("name") == "DATABASE_URL"), None)
reference = (database or {}).get("valueFrom", {}).get("secretKeyRef")

if not reference or not reference.get("name"):
    sys.exit("DATABASE_URL on the service is not a Secret Manager reference; refusing to guess.")

print(f'{reference["name"]}:{reference.get("key") or "latest"}')
print(annotations.get("run.googleapis.com/cloudsql-instances", ""))
print(template["spec"].get("serviceAccountName", ""))
print(annotations.get("run.googleapis.com/vpc-access-connector", ""))
