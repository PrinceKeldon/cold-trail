#!/usr/bin/env bash
# Submit the Cold Trail Android preview build to EAS via curl + GraphQL.
# Used because the EAS CLI's own requests to api.expo.dev hang up from this VM,
# while curl with a browser User-Agent gets through (see ~/AGENTS.md Expo lesson).
# Usage: EXPO_TOKEN=<token> ./submit-build-curl.sh <archive-url>
#   archive-url: public tarball URL, e.g. the GitHub codeload URL for the repo.
# The token is read from the environment only; never stored in this file.
set -euo pipefail
cd "$(dirname "$0")"

ARCHIVE_URL="${1:?usage: EXPO_TOKEN=... $0 <archive-url>}"
: "${EXPO_TOKEN:?EXPO_TOKEN must be set}"
APP_ID="48b3bbea-dbe3-4a47-9461-38b30536c9c9"
COMMIT="$(git rev-parse HEAD)"

python3 - "$ARCHIVE_URL" "$APP_ID" "$COMMIT" <<'PYEOF' > /tmp/cold-trail-build-payload.json
import json, sys
archive_url, app_id, commit = sys.argv[1], sys.argv[2], sys.argv[3]
payload = {
    "query": (
        "mutation CreateAndroidBuildMutation("
        "$appId: ID!, $job: AndroidJobInput!, $metadata: BuildMetadataInput) { "
        "build { createAndroidBuild(appId: $appId, job: $job, metadata: $metadata) { "
        "build { id } deprecationInfo { type message } } } }"
    ),
    "variables": {
        "appId": app_id,
        "job": {
            "type": "MANAGED",
            "projectArchive": {"type": "URL", "url": archive_url},
            "projectRootDirectory": ".",
            "version": {"versionCode": "1"},
            "mode": "BUILD",
            "releaseChannel": "preview",
            "triggeredBy": "EAS_CLI",
            "buildType": "APK",
            "buildProfile": "preview",
            "username": "agent1",
            "environment": "preview",
        },
        "metadata": {
            "appVersion": "1.0.0",
            "appBuildVersion": "1",
            "appName": "Cold Trail — Signal Test",
            "appIdentifier": "tech.keldon.coldtrail",
            "buildProfile": "preview",
            "distribution": "INTERNAL",
            "cliVersion": "28.5.0",
            "credentialsSource": "REMOTE",
            "environment": "preview",
            "gitCommitHash": commit,
            "isGitWorkingTreeDirty": False,
        },
    },
}
print(json.dumps(payload))
PYEOF

curl -s -m 60 \
  -A "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" \
  -H "Authorization: Bearer $EXPO_TOKEN" \
  -H "Content-Type: application/json" \
  --data @/tmp/cold-trail-build-payload.json \
  https://api.expo.dev/graphql
echo
