#!/bin/bash
# Every run of the analysis, in order of importance, in short turns under the shared CPU lock.
# Usage: all.sh OUT
cd "$(dirname "$0")/../../.." || exit 1
OUT=$1
H=rising-wolf,numa-woods,garden-wall
G=logan-pass,lake-mcdonald
go() {
  local rc=3
  while [ $rc = 3 ]; do
    flock /home/user/wt/.cpu.lock node scripts/relate/scratch/run.mjs --out "$OUT" "$@"
    rc=$?
    echo "$(date +%T) rc=$rc $*"
    [ $rc = 3 ] && sleep 2
  done
  [ $rc = 0 ] || echo "FAILED $*"
}
go --arms control,ctl-noice,ctl-nowell,ctl-nopowder,ctl-notrees --courses $H --seeds 1-40 --passages
go --arms control --courses $G --seeds 1-40
go --arms full,public,oracle,oracletrees --courses $H --seeds 1-40
go --arms noroutes,none,trees --courses $H --seeds 1-40
go --arms full,noroutes --courses $G --seeds 1-40
go --arms splitA,splitB --courses $H --rules 3 --seeds 1-40
go --arms treeA,treeB --courses $H --rules 3 --seeds 1-40
go --arms public-path,oracle-path,oracletrees-path,trees-path --courses $H --rules 3 --seeds 1-40
go --arms full-blindfold,oracle-blindfold,public-blindfold --courses $H --rules 3 --seeds 1-40
go --arms treePathA,treePathB --courses $H --rules 3 --seeds 1-40
echo ALL-DONE
