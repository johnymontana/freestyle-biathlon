#!/bin/bash
# One ticket in the queue for the CPU lock: works through jobs.txt in short turns. ticket.sh OUT
cd "$(dirname "$0")/../../.." || exit 1
rc=3
while [ $rc = 3 ]; do
  flock /home/user/wt/.cpu.lock node scripts/relate/scratch/run.mjs --out "$1" < /dev/null
  rc=$?
  echo "$(date +%T) rc=$rc"
done
