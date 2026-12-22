#!/bin/bash
# SCRATCH: second queue; waits for the first.
cd "$(dirname "$0")"
L="flock /home/user/wt/.cpu.lock"
while pgrep -f scratch/q1.sh >/dev/null || pgrep -f '\./q1.sh' >/dev/null; do sleep 10; done
$L bash -c 'date; node sweep.mjs logan-pass,rising-wolf 1 20; date'
$L bash -c 'date; node worth.mjs logan-pass,rising-wolf,numa-woods 11 10; node worth.mjs hidden-lake,many-glacier,josephine-bowl 1 20; date'
$L bash -c 'date; node mindsplit.mjs draw,drawall,veto 3 unpaced 1 40 rising-wolf; date'
$L bash -c 'date; node mindsplit.mjs draw,drawall 3 unpaced 1 40 logan-pass,numa-woods; date'
$L bash -c 'date; node knows.mjs rising-wolf,numa-woods,logan-pass,josephine-bowl 1 20; date'
$L bash -c 'date; node worth.mjs piegan-shoulder,lake-mcdonald,mount-brown,garden-wall 1 20; date'
$L bash -c 'date; node worth.mjs two-medicine,bowman-lake,reynolds-creek,iceberg-lake 1 20; date'
$L bash -c 'date; node sweep.mjs logan-pass,rising-wolf 21 20; date'
$L bash -c 'date; node sweep.mjs numa-woods,many-glacier 1 40; date'
$L bash -c 'date; node mindsplit.mjs draw,drawall 3 30 1 40 rising-wolf,logan-pass; date'
$L bash -c 'date; node mindsplit.mjs draw,drawall 3 30 1 40 numa-woods; node sweep.mjs rising-wolf,logan-pass,numa-woods,many-glacier 1 20 175 6.5,8.5 firm; date'
$L bash -c 'date; node knows.mjs piegan-shoulder,mount-brown,garden-wall,iceberg-lake,hidden-lake 1 20; date'
$L bash -c 'date; node mindsplit.mjs fresh,table:tried-r3 3 unpaced 1 40 logan-pass,rising-wolf; date'
$L bash -c 'date; node mindsplit.mjs fresh,table:tried-r3 3 unpaced 1 40 lake-mcdonald; node mindsplit.mjs fresh 3 60 1 20 logan-pass,rising-wolf,lake-mcdonald; date'
$L bash -c 'date; node mindsplit.mjs fresh 3 60 21 20 logan-pass,rising-wolf,lake-mcdonald; node mindsplit.mjs fresh 3 30 1 40 logan-pass,rising-wolf,lake-mcdonald; date'
$L bash -c 'date; node mindsplit.mjs table:tried-r3 3 30 1 40 logan-pass,rising-wolf,lake-mcdonald; date'
$L bash -c 'date; node mindsplit.mjs fresh,table:tried-r3 3 unpaced 1 40 logan-pass,rising-wolf,lake-mcdonald 2; node mindsplit.mjs fresh 3 unpaced 1 40 logan-pass,rising-wolf,lake-mcdonald 3; date'
