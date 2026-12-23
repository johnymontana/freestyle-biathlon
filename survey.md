# Job: read-only survey and design proposal for one later work of the plan

Read `common.md` first. You are a **surveyor and designer**. You change no tracked file and push
nothing. Your session prompt names the work (5, 6 or 7 of issue #430) and gives you its extra
notes. Your checkout is `main`.

## Why now

The works of issue #430 land one pull request at a time, in order. Work 1 (pull request #432) is in
review; the shortcut trial, a fix of the baked lines and work 2 follow. Your work's turn comes
later, and its builders should start from a design that has already met the code. Your report is
that design. A fresh checker will try to break it before anyone builds.

## What to read

1. Issue #430, all of it: the purpose, the decisions 1 to 20, the pass marks, and your work's
   section with its checkboxes.
2. The issues and pull requests your work's section names (the merged pull request whose gaps it
   lists, the draft pull request it adopts if any, and each review comment on them):
   `gh api repos/johnymontana/freestyle-biathlon/pulls/<n>`, `.../pulls/<n>/comments`,
   `.../issues/<n>/comments`, `.../pulls/<n>/files`. A draft's branch can be fetched by name.
3. The code on `main` that your work touches, the tests for it, and the architecture decision
   records that govern it (`docs/adr/`, see `AGENTS.md` for how to find the records for a file).
4. Pull request #432's branch `claude/relate-decisions` where your work builds on what it adds
   (learned trees in the rider graph; the reason a rider went round a tree, returned by the query
   that walked the graph; one committed record per turn).

## What to find out, by running things

- **The state today.** For each checkbox of your work: is it still true on `main`? Reproduce each
  gap with a command and say what it printed. Correct what the issue has wrong.
- **What a player or a comparison table would notice.** For each feature of your work, say what a
  rider does differently with it on, or what appears on screen, and how that would be shown: which
  measure, on which courses, on against off on the same tuning seeds (1 to 100). If a feature
  cannot change a result or anything visible, say so plainly: that is the most useful finding.
- **What only the graph gives.** For each feature, say what a plain data structure would do as
  well, and what the graph query adds (often: the reason it returns with the answer). Do not claim
  more than that.
- **Costs.** Statement times against the limits in the tests, the size budget (`pnpm size`), the
  frame budget, memory.

## What to propose

- A design in pieces that different builders can build side by side **because they touch different
  files**. For each piece: the files, what it builds, its tests, what it must not change, and the
  measurement that shows it works.
- The order of the pieces, and what each needs from works 1 to 4 before it can start.
- For a work that adopts a draft pull request: what to keep from the draft's branch, what to
  redo, and how hard merging current `main` into it is (try the merge in a scratch clone and report
  the conflicts; push nothing).
- The headline Cypher for the pull request's showcase note, and how its time would be measured.
- Two or three questions for the maintainer, only where the decision is truly theirs (it changes
  what a feature is for, what a player meets, or a mark), each with options and your recommendation
  and the evidence. Not questions you can answer by measuring.
- What would make your design wrong, and the cheapest experiment that would show it.

## Report

As `common.md` says, but this report may be up to 20,000 characters. Order: Outcome; state today
(a table: checkbox, true or not, how shown); what a player or table would notice; the design in
pieces; the order and dependencies; questions for the maintainer; what would make it wrong; not
verified.
