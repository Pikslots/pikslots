#!/bin/sh
# Writes /config.js from the container's environment when it starts, so one image works for any
# domain. The nginx image's entrypoint runs every executable script in /docker-entrypoint.d/
# before starting nginx, and stops the container if one fails.
#
#   PIKSLOTS_API_URL          required  The API's public URL, e.g. https://api.example.com
#   PIKSLOTS_ROOT_DOMAIN      required  e.g. example.com: dashboard at app.example.com, booking pages at <slug>.example.com
#   PIKSLOTS_HTTPS_ENABLED    optional  true or false. Defaults to true when PIKSLOTS_API_URL is https.
#   PIKSLOTS_FACEBOOK_APP_ID  optional  Enables the Messenger share option.

set -eu

config_file="${PIKSLOTS_CONFIG_FILE:-/usr/share/nginx/html/config.js}"

fail() {
	echo "pikslots-ui: $1" >&2
	exit 1
}

api_url="${PIKSLOTS_API_URL:-}"
root_domain="${PIKSLOTS_ROOT_DOMAIN:-}"
facebook_app_id="${PIKSLOTS_FACEBOOK_APP_ID:-}"

[ -n "$api_url" ] || fail "PIKSLOTS_API_URL is required, e.g. PIKSLOTS_API_URL=https://api.example.com"
[ -n "$root_domain" ] || fail "PIKSLOTS_ROOT_DOMAIN is required, e.g. PIKSLOTS_ROOT_DOMAIN=example.com"

case "$api_url" in
	http://?* | https://?*) ;;
	*) fail "PIKSLOTS_API_URL must start with http:// or https://, got '$api_url'" ;;
esac

case "$root_domain" in
	*/* | *:* | *' '*) fail "PIKSLOTS_ROOT_DOMAIN must be a bare domain such as example.com (no scheme, port or path), got '$root_domain'" ;;
esac

case "${PIKSLOTS_HTTPS_ENABLED:-}" in
	true) https_enabled=true ;;
	false) https_enabled=false ;;
	'')
		case "$api_url" in
			https://*) https_enabled=true ;;
			*) https_enabled=false ;;
		esac
		;;
	*) fail "PIKSLOTS_HTTPS_ENABLED must be true or false, got '$PIKSLOTS_HTTPS_ENABLED'" ;;
esac

# A JSON string literal: backslashes and double quotes escaped, line breaks removed.
json_string() {
	printf '"%s"' "$(printf '%s' "$1" | tr -d '\r\n' | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"
}

cat >"$config_file" <<CONFIG
// Written by the container at start from PIKSLOTS_* environment variables. Edits are lost on restart.
window.__PIKSLOTS__ = {
	apiUrl: $(json_string "$api_url"),
	rootDomain: $(json_string "$root_domain"),
	httpsEnabled: $https_enabled,
	facebookAppId: $(json_string "$facebook_app_id")
};
CONFIG

echo "pikslots-ui: wrote $config_file (api: $api_url, root domain: $root_domain, https: $https_enabled)"
