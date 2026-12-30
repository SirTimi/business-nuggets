"""Reads a Cloud Run service description (JSON, on stdin) and prints, one per
line, how that service reaches its database:

  1. its Cloud SQL instance(s), or an empty line
  2. its service account, or an empty line
  3. its VPC connector, or an empty line

Which database login to use is not taken from the service: the API connects
with a restricted account, and migrations need the account that owns the tables.
"""

import json
import sys

service = json.load(sys.stdin)
template = service["spec"]["template"]
annotations = template.get("metadata", {}).get("annotations", {})

print(annotations.get("run.googleapis.com/cloudsql-instances", ""))
print(template["spec"].get("serviceAccountName", ""))
print(annotations.get("run.googleapis.com/vpc-access-connector", ""))
