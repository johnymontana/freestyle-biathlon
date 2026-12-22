#!/bin/bash
# One queue of runs in short turns under the shared CPU lock. lane.sh OUT LISTFILE
# LISTFILE: one line of run.mjs arguments a job. Lists are in this folder: lane-a.txt, lane-b.txt.
cd "$(dirname "$0")/../../.." || exit 1
while read -r -a job; do
  [ ${#job[@]} -gt 0 ] || continue
  rc=3
  while [ $rc = 3 ]; do
    flock /home/user/wt/.cpu.lock node scripts/relate/scratch/run.mjs --out "$1" "${job[@]}" < /dev/null
    rc=$?
    echo "$(date +%T) rc=$rc ${job[*]}"
    [ $rc = 3 ] && sleep 2
  done
  [ $rc = 0 ] || echo "FAILED ${job[*]}"
done < "$2"
echo "ALL-DONE $2"
