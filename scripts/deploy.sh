#!/usr/bin/env bash

# ============================================================
# Deploy script: foodstability (Angular 13 SPA)
# Called by GitHub Actions on push to main.
# Manual: bash /var/www/foodstability/scripts/deploy.sh
#         (DEPLOY_BRANCH=<branch> to deploy another branch)
#
# Each build goes to releases/<timestamp>; nginx serves the `current`
# symlink, which is swapped atomically only after a successful build.
# ============================================================

set -euo pipefail

APP_DIR="/var/www/foodstability"
BRANCH="${DEPLOY_BRANCH:-main}"
KEEP=3

cd "$APP_DIR"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Starting foodstability deployment ($BRANCH)..."

# 1. Pull latest code
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"

# 2. Dependencies (.npmrc sets legacy-peer-deps)
npm ci --no-audit --no-fund

# 3. Production build into a new release directory
RELEASE="releases/$(date +%Y%m%d-%H%M%S)"
mkdir -p releases
node --max-old-space-size=4096 ./node_modules/@angular/cli/bin/ng build \
  --configuration production --output-path "$RELEASE"
test -f "$RELEASE/index.html"

# 4. Atomically point `current` at the new release
ln -sfn "$RELEASE" current.tmp
mv -Tf current.tmp current

# 5. Keep only the newest $KEEP releases
ls -1dt releases/*/ | tail -n +$((KEEP + 1)) | xargs -r rm -rf

echo "[$(date '+%Y-%m-%d %H:%M:%S')] foodstability deployment complete: $(readlink current)"
