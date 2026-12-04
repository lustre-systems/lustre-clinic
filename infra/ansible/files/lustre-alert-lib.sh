# Shared by lustre-hardware-monitor, lustre-security-monitor and
# lustre-monitor-summary (tasks/monitoring.yml). Source it; it sets nothing
# when sourced beyond the functions and MON_DIR.
#
# queue writes an alert to an on-disk outbox first, stamped with the time it
# happened, and flush retries the outbox until Discord takes it, oldest first.
# So an alert raised while the router is down still arrives, late. Every alert
# is also appended to alerts.log, which the daily summary counts.
#
# The webhook is the prod stack's, read from its generated .env on every send,
# so nothing here holds a secret and a rotated URL is followed. Discord gets the
# clinic, a code and one sentence. Callers pass numbers, IPs and file paths
# only, never patient data, and run text from logs through clean first.

MON_DIR=${LUSTRE_MON_DIR:-/var/lib/lustre-monitoring}
ENV_FILE=${LUSTRE_ENV_FILE:-/opt/lustre-prod/.env}
OUTBOX="$MON_DIR/outbox"
mkdir -p "$OUTBOX"

log() {
    printf '%s\n' "$*" >&2
}

# Text that came from a log or a file name goes into a JSON string, so keep to
# a safe alphabet and cap the length. Nothing else survives.
clean() {
    printf '%s' "$1" | tr -cd '[:alnum:] ._/@:,=+%-' | cut -c1-200
}

queue() {
    local code=$1 summary=$2 temporary="$OUTBOX/.queue.$$"
    log "ALERT $code: $summary"
    printf '%s %s\n' "$(date +%s)" "$code" >>"$MON_DIR/alerts.log"
    printf '%s\n%s\n' "$code" "$summary" >"$temporary" &&
        mv "$temporary" "$OUTBOX/$(date +%s%N)-$code"
}

webhook() {
    [[ -r $ENV_FILE ]] || return
    sed -n 's/^DISCORD_WEBHOOK_URL=//p' "$ENV_FILE" | tail -n 1
}

# Two monitors share one outbox, so only one sends at a time.
flush() {
    local url message code summary lock
    url=$(webhook)
    [[ -n $url ]] || return 0
    if [[ $url != https://* ]]; then
        log "DISCORD_WEBHOOK_URL is not https; alerts stay queued"
        return 0
    fi
    exec {lock}>"$MON_DIR/flush.lock"
    flock -n "$lock" || { exec {lock}>&-; return 0; }
    for message in "$OUTBOX"/*; do
        [[ -e $message ]] || break
        code=
        summary=
        # A record that is not two non-empty lines would block every alert
        # behind it, so it is dropped rather than retried.
        if ! { read -r code && read -r summary; } <"$message" || [[ -z $code || -z $summary ]]; then
            log "dropping unreadable alert record $message"
            rm -f "$message"
            continue
        fi
        if curl -fsS --max-time 10 -H 'content-type: application/json' \
            -d "{\"content\":\"**${LUSTRE_CLINIC:-clinic}** \`$code\`\\n$summary\"}" \
            "$url" >/dev/null 2>&1; then
            rm -f "$message"
        else
            break
        fi
    done
    exec {lock}>&-
}

# A condition's state survives a restart of the service, so a restart in the
# middle of a hot spell does not alert twice. ACTIVE_DIR is the caller's.
declare -A streak
is_active() { [[ -e "$ACTIVE_DIR/active.$1" ]]; }

# condition KEY BAD TICKS CODE START CLEARED
#   BAD is 1 when the reading is over the threshold right now. After TICKS bad
#   samples in a row it raises CODE once; the first good sample clears it.
condition() {
    local key=$1 bad=$2 ticks=$3 code=$4 start=$5 cleared=$6
    if ((bad)); then
        streak[$key]=$((${streak[$key]:-0} + 1))
        if ((streak[$key] >= ticks)) && ! is_active "$key"; then
            : >"$ACTIVE_DIR/active.$key"
            queue "$code" "$start"
        fi
    else
        streak[$key]=0
        if is_active "$key"; then
            rm -f "$ACTIVE_DIR/active.$key"
            queue "$code" "$cleared"
        fi
    fi
}
