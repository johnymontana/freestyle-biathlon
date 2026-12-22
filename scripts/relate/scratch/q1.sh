#!/bin/bash
# SCRATCH: queue of locked chunks, about 5 minutes each.
cd "$(dirname "$0")"
L="flock /home/user/wt/.cpu.lock"
$L bash -c 'date; node record.mjs silent 3 1 40; node record.mjs silent 3 41 60; node record.mjs explore 3 41 60; date'
$L bash -c 'date; node record.mjs explore 3 1 40; node table.mjs silent 3 41 seen-r3; node table.mjs explore 3 41 tried-r3; node split.mjs always:draft,always:slingshot,always:undercut,never:shove 3 1 10; date'
$L bash -c 'date; node split.mjs learn,table:seen-r3,table:tried-r3,greedy:tried-r3 3 1 16; date'
$L bash -c 'date; node split.mjs learn,table:seen-r3,table:tried-r3,greedy:tried-r3 3 17 24; date'
$L bash -c 'date; node worth.mjs logan-pass,rising-wolf,numa-woods 1 10; date'
