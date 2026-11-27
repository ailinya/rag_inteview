#!/bin/sh
set -eu

url="http://127.0.0.1:9000/${RUSTFS_BUCKET}"
signed_request() {
    curl --silent --show-error --aws-sigv4 'aws:amz:us-east-1:s3' \
        --user "$RUSTFS_ACCESS_KEY:$RUSTFS_SECRET_KEY" "$@" "$url"
}

status=$(signed_request --head --output /dev/null --write-out '%{http_code}')
case "$status" in
    200) echo "Bucket exists: $RUSTFS_BUCKET" ;;
    404) signed_request --fail --request PUT && echo "Created bucket: $RUSTFS_BUCKET" ;;
    *) echo "Bucket check returned HTTP $status" >&2; exit 1 ;;
esac
