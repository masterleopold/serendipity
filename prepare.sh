#!/bin/bash
set -eu
revision=fdd929a15027c564ee31691f773d47509f6c6cb7
mkdir -p .lab/v2
mkdir .lab/peps
curl -fsSL "https://codeload.github.com/python/peps/tar.gz/$revision" -o .lab/peps.tar.gz
tar -xzf .lab/peps.tar.gz --strip-components=2 -C .lab/peps "peps-$revision/peps/pep-????.rst"
