#!/bin/bash
# SCRATCH: every measurement, in locked chunks of about 5 minutes, queued in order.
cd "$(dirname "$0")"
D=/tmp/claude-0/s/622987752893/scratchpad/p1b/an-contests-data
# These chunks ran from earlier copies of this queue; pass all to run them again.
[ "$1" = all ] && chunks=("node record.mjs silent 3 1 40; node record.mjs silent 3 41 60; node record.mjs explore 3 41 60"
"node record.mjs explore 3 1 40; node table.mjs silent 3 41 seen-r3; node table.mjs explore 3 41 tried-r3; node split.mjs always:draft,always:slingshot,always:undercut,never:shove 3 1 10"
"node worth.mjs logan-pass,rising-wolf,numa-woods 1 20"
"node mindsplit.mjs draw,drawall 3 unpaced 1 40 rising-wolf"
"node split.mjs learn,table:seen-r3,table:tried-r3,greedy:tried-r3 3 1 16"
"node worth.mjs hidden-lake,many-glacier,josephine-bowl 1 20"
"node knows.mjs rising-wolf,numa-woods,logan-pass,josephine-bowl 1 20"
"node sweep.mjs logan-pass,rising-wolf 1 20"
) || chunks=()
chunks+=(
"node mindsplit.mjs firm,firmall 3 unpaced 1 40 rising-wolf"
"node worth.mjs logan-pass,rising-wolf,numa-woods 1 20 175 6.5 worth3; node sweep.mjs numa-woods,many-glacier,rising-wolf,logan-pass 1 20 125,150,175,200 5.5,6.5,7.5 firm"
"node mindsplit.mjs firm,firmall 3 30 1 40 numa-woods,rising-wolf"
"node sweep.mjs numa-woods,many-glacier 1 40"
"node mindsplit.mjs draw,firm,firmall 3 unpaced 1 40 logan-pass"
"node mindsplit.mjs firm,firmall 3 unpaced 1 40 numa-woods"
"node record.mjs silent 2 1 40; node record.mjs explore 2 41 60; node table.mjs explore 2 41 tried-r2; node split.mjs learn,table:tried-r2 2 1 40"
"node mindsplit.mjs fresh,table:tried-r3 3 unpaced 1 40 rising-wolf"
"node knows.mjs piegan-shoulder,mount-brown,garden-wall,iceberg-lake 1 20"
"node mindsplit.mjs firm,firmall 3 30 1 40 logan-pass"
"node mindsplit.mjs fresh 3 30 1 40 logan-pass,rising-wolf,lake-mcdonald"
"node mindsplit.mjs fresh,table:tried-r3 3 unpaced 1 40 lake-mcdonald"
"node mindsplit.mjs fresh 3 60 1 40 rising-wolf,lake-mcdonald"
"node mindsplit.mjs fresh,table:tried-r3 3 unpaced 1 40 logan-pass"
)
# At most four of these wait for the lock at once, so other people's jobs get their turns.
export D
one() { flock /home/user/wt/.cpu.lock bash -c "echo \"[\$(date +%T)] $1\"; $1; echo \"[\$(date +%T)] end\"" >> $D/queue.log 2>&1; }
export -f one
printf '%s\0' "${chunks[@]}" | xargs -0 -P 4 -I{} bash -c 'sleep 0.$((RANDOM % 3)); one "$1"' _ {}
