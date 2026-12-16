#!/usr/bin/env sh
# One-time bootstrap for HTTPS on cireva.site.
# nginx refuses to start when the live certificate files are missing, so this
# issues a throwaway self-signed pair first, starts the stack, then exchanges
# it for a real Let's Encrypt certificate via HTTP-01.
#
# Usage (on the VPS, from the repo root):
#   sh deploy/init-letsencrypt.sh you@example.com

set -eu

DOMAIN=cireva.site
EMAIL=${1:?Usage: sh deploy/init-letsencrypt.sh <email>}
CERT_DIR=deploy/nginx/certs/live/$DOMAIN

mkdir -p "$CERT_DIR"

if [ -f "$CERT_DIR/fullchain.pem" ]; then
  echo "Certificate already present at $CERT_DIR - skipping bootstrap."
  exit 0
fi

echo "1/3 Issuing temporary self-signed certificate so nginx can start..."
openssl req -x509 -nodes -newkey rsa:2048 -days 1 \
  -keyout "$CERT_DIR/privkey.pem" \
  -out "$CERT_DIR/fullchain.pem" \
  -subj "/CN=$DOMAIN"

echo "2/3 Starting the stack..."
docker compose -f deploy/docker-compose.yml --env-file .env.production up -d nginx
sleep 3

echo "3/3 Requesting the real Let's Encrypt certificate..."
docker compose -f deploy/docker-compose.yml --env-file .env.production run --rm --entrypoint sh certbot \
  -c "certbot certonly --webroot -w /var/www/certbot -d $DOMAIN -d www.$DOMAIN --email $EMAIL --agree-tos --no-eff-email --non-interactive"

echo "Reloading nginx with the real certificate..."
docker compose -f deploy/docker-compose.yml --env-file .env.production exec nginx nginx -s reload

echo "Done. https://cireva.site should now serve over TLS."
