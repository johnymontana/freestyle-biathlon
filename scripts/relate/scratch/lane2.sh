#!/bin/bash
# lane.sh "course rules first arms" ...: each chunk of 50 seeds under its own turn of the CPU lock.
O=/tmp/claude-0/s/622987752893/scratchpad/p1b/an-overtakes-data
cd /home/user/wt/an-overtakes
for j in "$@"; do set -- $j
  flock /home/user/wt/.cpu.lock node scripts/relate/scratch/record.mjs --out $O/$1-r$2-$3${6}.jsonl --courses $1 --rules $2 --first $3 --count ${5:-50} --arms $4 > $O/$1-r$2-$3${6}.log 2>&1
  echo "$(date +%T) $j exit $?"
done
