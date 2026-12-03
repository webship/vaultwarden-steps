#!/usr/bin/env bash
# The demo of this pack's own suite, from nothing: the official Vaultwarden image of a line, by its digest, with the
# web vault it bundles, served over HTTPS by the server's own TLS (a self-signed certificate made here: the web vault
# calls its API only over HTTPS, even on localhost), signups on, no mail, and the admin panel's token given to the
# server only as its argon2 hash, made by the server's own `hash` command.
#   VAULTWARDEN_ADMIN_TOKEN=… bash .github/scripts/build-demo.sh <line>     (1.37.5 or 1.36.0)
# The token is read from the environment, never from the command line, and never printed.
set -uo pipefail
LINE="${1:-1.37.5}"
case "${LINE}" in
  1.37.5) IMAGE='docker.io/vaultwarden/server@sha256:4fe17f415f90087377d37c755e0ea3cf189dcc6794e49cdd2a9adbb4937d9e1f' ; PORT=8610 ;;
  1.36.0) IMAGE='docker.io/vaultwarden/server@sha256:d626d04934cd1192ad8ced1adb975099fca78cec33ab467d2d3c923cde7f3b0c' ; PORT=8611 ;;
  *) echo "No line ${LINE}: the demo has 1.37.5 and 1.36.0." ; exit 1 ;;
esac
[ -n "${VAULTWARDEN_ADMIN_TOKEN:-}" ] || { echo "Set VAULTWARDEN_ADMIN_TOKEN in the environment: the admin panel's token of the demo." ; exit 1 ; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TAG="${LINE//./-}" ; NAME="vaultwarden-steps-${TAG}" ; DIR="${ROOT}/demo-app/${TAG}"
docker rm -f "${NAME}" > /dev/null 2>&1 ; docker volume rm "${NAME}-data" > /dev/null 2>&1
rm -rf "${DIR}" ; mkdir -p "${DIR}/tls" ; chmod 700 "${DIR}"
docker pull -q "${IMAGE}" > /dev/null || exit 1

# The certificate, for localhost; its key readable by you only, and by the server's container.
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" -keyout "${DIR}/tls/key.pem" -out "${DIR}/tls/cert.pem" 2> /dev/null || exit 1
chmod 600 "${DIR}/tls/key.pem"

# The token's argon2 hash: the server's hash command reads from a terminal, so it is given one (script); only its
# ADMIN_TOKEN line is kept.
HASH="$(printf '%s\n%s\n' "${VAULTWARDEN_ADMIN_TOKEN}" "${VAULTWARDEN_ADMIN_TOKEN}" \
  | script -qec "docker run --rm -it --entrypoint /vaultwarden ${IMAGE} hash --preset owasp" /dev/null 2> /dev/null \
  | tr -d '\r' | sed -n "s/^ADMIN_TOKEN='\(.*\)'$/\1/p")"
[ -n "${HASH}" ] || { echo "The admin token could not be hashed." ; exit 1 ; }
# A test server: its sign-in, admin and unauthenticated (1.37) rate limits (a burst of 10, then one a minute, by default) raised, since a
# suite signs in, and signs up, many times a minute.
( umask 077 ; printf 'ADMIN_TOKEN=%s\nSIGNUPS_ALLOWED=true\nDOMAIN=https://localhost:%s\nROCKET_TLS={certs="/tls/cert.pem",key="/tls/key.pem"}\nLOGIN_RATELIMIT_SECONDS=1\nLOGIN_RATELIMIT_MAX_BURST=1000\nADMIN_RATELIMIT_SECONDS=1\nADMIN_RATELIMIT_MAX_BURST=1000\nUNAUTHENTICATED_RATELIMIT_SECONDS=1\nUNAUTHENTICATED_RATELIMIT_MAX_BURST=1000\n' "${HASH}" "${PORT}" > "${DIR}/env" )

docker run -d --name "${NAME}" --init --memory 512m -p "127.0.0.1:${PORT}:80" --env-file "${DIR}/env" \
  -v "${NAME}-data:/data" -v "${DIR}/tls:/tls:ro" "${IMAGE}" > /dev/null || exit 1
for i in $(seq 1 90) ; do
  if curl -kfs "https://127.0.0.1:${PORT}/alive" > /dev/null ; then
    echo "The demo of Vaultwarden ${LINE} is up at https://localhost:${PORT} ($(curl -ks "https://127.0.0.1:${PORT}/version.json" | tr -d ' {}"\n'))." ; exit 0
  fi
  sleep 1
done
echo "The demo of Vaultwarden ${LINE} did not answer." ; docker logs --tail 40 "${NAME}" ; exit 1
