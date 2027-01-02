#!/bin/sh
# Puts web/dist/ on GitHub Pages: a `gh-pages` branch with one commit, which replaces the old one.
# So the repository does not grow by 21 MB each time. No other branch changes.
set -eu
cd "$(dirname "$0")"
[ -s dist/crypt.wasm ] || { echo "build first: make web-build" >&2; exit 1; }
remote=$(git remote get-url origin)
from=$(git rev-parse --short HEAD)
site=$(mktemp -d)
trap 'rm -rf "$site"' EXIT
mkdir "$site/crypt"
cp -r dist/. "$site/crypt/"
touch "$site/.nojekyll" # plain files: GitHub must not run Jekyll on them
cat > "$site/index.html" <<'HTML'
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blood playground</title>
<body style="font: 18px/1.5 system-ui; max-width: 36em; margin: 3em auto; padding: 0 1em">
<h1>Blood playground</h1>
<ul><li><a href="crypt/">Crypt Watch</a>: a small 3D game in Blood. It needs a keyboard and a mouse.</li></ul>
<p><a href="https://github.com/audryus/blood-playground">The code</a></p>
</body>
</html>
HTML
git -C "$site" init -q -b gh-pages
git -C "$site" add -A
git -C "$site" commit -q -m "crypt: the browser version, built from $from"
git -C "$site" push -q --force "$remote" gh-pages
echo "pushed gh-pages; GitHub needs about a minute to show it"
