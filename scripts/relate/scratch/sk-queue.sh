#!/bin/bash
# SKEPTIC: two lanes, so at most two commands wait for the lock. sk-queue.sh <lane> <pid to wait for>
cd "$(dirname "$0")"; export SCRATCH_OUT=/tmp/claude-0/s/622987752893/scratchpad/p1b/sk-contests-data/
while kill -0 $2 2>/dev/null; do sleep 2; done
run() { flock /home/user/wt/.cpu.lock bash -c "date +%T; echo '$1'; $1; echo exit \$?; date +%T" >> $SCRATCH_OUT/lane$L.log 2>&1; }
L=$1
if [ $1 = 1 ]; then
run "PRICE=1 node mindsplit.mjs firmall,stayall 3 unpaced 20401 20 rising-wolf,numa-woods"
run "node mindsplit.mjs firm150 3 30 20401 40 numa-woods,rising-wolf,logan-pass 2,3"
run "node mindsplit.mjs firm,firmall 3 30 20401 40 logan-pass"
else
run "node worth.mjs logan-pass,rising-wolf,numa-woods,mount-brown,josephine-bowl,iceberg-lake 20401 20"
run "PRICE=1 node mindsplit.mjs firmall,stayall 3 unpaced 20401 20 piegan-shoulder,mount-brown"
run "node split.mjs own:own-r3,pair:own-r3,never:shove 3 20401 40; node split.mjs learn,table:tried-r2 2 20401 40"
fi
