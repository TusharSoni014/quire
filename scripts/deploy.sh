#!/usr/bin/env bash
# Builds Quire on this computer and, with --deploy, uploads it to Vercel.
# No build ever runs in the cloud.
#
#   wsl bash scripts/deploy.sh            build only
#   wsl bash scripts/deploy.sh --deploy   build, then publish to production
#
# It runs in Linux because the output contains symlinks, which Windows blocks.
# On macOS or Linux, leave out "wsl". The first upload needs `vercel login` there.
#
# The build folder never receives .env files, so no secret can end up in the upload.
set -euo pipefail

project="$(cd "$(dirname "$0")/.." && pwd)"
work="$HOME/.cache/quire-build"
tools="$HOME/.cache/quire-tools"

mkdir -p "$work/.vercel"
rsync -a --delete \
  --exclude node_modules --exclude .next --exclude .git --exclude '.env*' --exclude .vercel \
  "$project/" "$work/"
cp "$project/.vercel/project.json" "$work/.vercel/project.json"

npm install --prefix "$tools" --no-audit --no-fund --loglevel=error node@24 vercel@69.10.0
export PATH="$tools/node_modules/.bin:$PATH"
cd "$work"
echo "Building with Node $(node -v)"

npm ci --no-audit --no-fund --loglevel=error
rm -rf .vercel/output
vercel build --prod --yes

if [[ "${1:-}" == "--deploy" ]]; then
  vercel deploy --prebuilt --prod --yes
else
  echo "Built in $work. Add --deploy to publish."
fi
