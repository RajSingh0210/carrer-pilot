#!/bin/sh
# Saves the database once a day and deletes copies older than KEEP_DAYS.
set -eu
umask 077

while true; do
  file="/backups/careerpilot-$(date -u +%Y%m%d-%H%M%S).dump"
  # Written under another name first, so an interrupted copy never looks complete.
  if pg_dump --format=custom --file="$file.partial" && mv "$file.partial" "$file"; then
    echo "Saved $file"
    find /backups -name "careerpilot-*.dump" -mtime "+$KEEP_DAYS" -delete
  else
    echo "Backup failed" >&2
    rm -f "$file.partial"
  fi
  sleep 86400
done
