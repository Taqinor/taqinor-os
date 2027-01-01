#!/bin/sh
# READ-ONLY. Counts bell openings and "read" requests per day in the nginx log. Prints counts only.
docker logs erp-agentique-nginx-1 2>/dev/null | awk '
{ if (split($0, q, "\"") < 3) next
  split(q[2], r, " "); split(q[3], s, " "); m = r[1]; u = r[2]; c = s[1]
  if (!match($0, /\[[0-9]+\/[A-Za-z]+\/[0-9]+/)) next
  d = substr($0, RSTART + 1, RLENGTH - 1); if (!(d in seen)) { seen[d] = 1; o[++n] = d }
  if (m == "GET"  && u ~ /\/adminops\/annonces\/(\?|$)/) bell[d]++
  if (m == "POST" && u ~ /\/notifications\/notifications\/[0-9]+\/read\//) { if (c ~ /^2/) one[d]++; else bad[d]++ }
  if (m == "POST" && u ~ /\/notifications\/notifications\/read-all\//) { if (c ~ /^2/) all[d]++; else bad[d]++ }
  if (m == "GET"  && u ~ /\/notifications\/notifications\/unread-count\//) poll[d]++ }
END { print "day | bell opened | one marked read | mark all read | failed marks | background checks"
  for (i = 1; i <= n; i++) { d = o[i]; print d, "|", bell[d]+0, "|", one[d]+0, "|", all[d]+0, "|", bad[d]+0, "|", poll[d]+0 } }'
