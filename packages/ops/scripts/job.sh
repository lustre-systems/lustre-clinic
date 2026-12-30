#!/usr/bin/env bash
# job.sh <exit-file> <secret-file or ''> <command...>
# Runs a deploy apart from the dashboard, so closing the dashboard does not stop one halfway. The exit
# code goes to a file for the dashboard to find when it is open again.
exit_file="$1"
secret="$2"
shift 2
trap '[ -z "$secret" ] || rm -f "$secret"' EXIT
"$@"
code=$?
echo "$code" >"$exit_file"
