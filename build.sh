#!/usr/bin/env bash

set -e

ROOT_DIR=`dirname $0`
SOURCE="${ROOT_DIR}/src/eitdump.c"
OUTPUT_DIR="${ROOT_DIR}/core"
OUTPUT="${OUTPUT_DIR}/eitdump"

if ! command -v gcc >/dev/null 2>&1; then
    echo "Error: gcc is required to build eitdump but was not found in PATH." >&2
    echo "Install gcc (and the Linux DVB headers), then run ./build.sh again." >&2
    exit 1
fi

if [[ ! -f "${SOURCE}" ]]; then
    echo "Error: eitdump source file not found: ${SOURCE}" >&2
    exit 1
fi

mkdir -p "${OUTPUT_DIR}" || {
    echo "Error: could not create output directory: ${OUTPUT_DIR}" >&2
    exit 1
}

echo "Building eitdump..."
if ! gcc -O2 -Wall "${SOURCE}" -o "${OUTPUT}"; then
    echo "Error: failed to compile ${SOURCE}." >&2
    echo "Check the compiler diagnostics above for missing headers or source errors." >&2
    exit 1
fi

echo "Built ${OUTPUT}"
