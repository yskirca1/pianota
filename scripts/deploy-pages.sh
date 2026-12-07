#!/usr/bin/env bash
# Publishes the app to GitHub Pages (branch gh-pages) so it is served, unlisted, at
# https://yusufselimkirca.com/pianota/ — the user site's custom domain covers project
# sites. Nothing on the main site links here; index.html carries a noindex tag.
# Usage: npm run deploy:pages   (run from a clean main)
set -euo pipefail
cd "$(dirname "$0")/.."

BASE_PATH=/pianota/ npm run build
touch dist/.nojekyll   # serve files as-is (no Jekyll processing)
# Vercel watches every branch of this repo; gh-pages holds only built files, so a
# Vercel build of it fails ("vite build" exited with 127). Turn it off for this branch.
echo '{ "git": { "deploymentEnabled": false } }' > dist/vercel.json

rev=$(git rev-parse --short HEAD)
tmp=$(mktemp -d)
trap 'git worktree remove --force "$tmp" >/dev/null 2>&1 || true' EXIT

if git ls-remote --exit-code --heads origin gh-pages >/dev/null 2>&1; then
  git fetch -q origin gh-pages
  git worktree add -q "$tmp" origin/gh-pages
  git -C "$tmp" checkout -q -B gh-pages
else
  git worktree add -q --detach "$tmp"
  git -C "$tmp" checkout -q --orphan gh-pages
fi
git -C "$tmp" rm -rqf --ignore-unmatch . >/dev/null
git -C "$tmp" clean -fdxq
cp -R dist/. "$tmp"/
git -C "$tmp" add -A
git -C "$tmp" commit -qm "deploy: $rev" || echo "nothing changed"
git -C "$tmp" push -q origin gh-pages
echo "Published $rev to gh-pages"

# The plain build (base /) is what Vercel uses; rebuild so dist/ matches it again.
npm run build >/dev/null
