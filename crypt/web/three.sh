#!/bin/sh
# Downloads three.js (MIT) at one version, checks its hash, and keeps only the files the page uses.
set -eu
version=0.188.0
want=GaivmqgAanchd5Jcw3qV2BY6HwWjkJsYDIuG7MHFNAiVFqrJJjgUtZR+wfCNNIfoWb7pFGcI5nywzfeyvCamYg==
out=vendor/three
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fsSL --retry 3 "https://registry.npmjs.org/three/-/three-$version.tgz" -o "$tmp/three.tgz"
have=$(openssl dgst -sha512 -binary "$tmp/three.tgz" | base64 -w0)
[ "$have" = "$want" ] || { echo "three.js: wrong hash" >&2; exit 1; }
tar -xzf "$tmp/three.tgz" -C "$tmp"
mkdir -p "$out"
cp "$tmp/package/LICENSE" "$tmp/package/build/three.module.js" "$tmp/package/build/three.core.js" "$out/"
for file in loaders/GLTFLoader utils/SkeletonUtils utils/BufferGeometryUtils \
    postprocessing/EffectComposer postprocessing/Pass postprocessing/MaskPass postprocessing/ShaderPass \
    postprocessing/RenderPass postprocessing/UnrealBloomPass postprocessing/OutputPass \
    shaders/CopyShader shaders/LuminosityHighPassShader shaders/OutputShader; do
    mkdir -p "$out/addons/$(dirname $file)"
    cp "$tmp/package/examples/jsm/$file.js" "$out/addons/$file.js"
done
echo "three.js $version ready in $out"
