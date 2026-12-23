#!/bin/bash
# SCRATCH: the chunks left after the restart, one lock at a time, most important first.
cd "$(dirname "$0")"
D=/tmp/claude-0/s/622987752893/scratchpad/p1b/an-contests-data
while IFS= read -r c; do
  [ -z "$c" ] && continue
  flock /home/user/wt/.cpu.lock bash -c "echo \"[\$(date +%T)] $c\"; $c; echo \"[\$(date +%T)] end \$?\"" >> $D/queue2.log 2>&1
done
