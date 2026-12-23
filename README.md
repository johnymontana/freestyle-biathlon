# Job briefs for the Relate rider-minds lane

This branch holds briefs for workers on separate machines. It shares no history with `main`, is not
part of the code, runs no CI and is never merged. The plan and the decisions are in issue #430.

- `common.md`: rules for every worker.
- `review-common.md` and `review-*.md`: the independent review of pull request #432.
- `trial.md`, `trial-verify.md`: the shortcut trial (work 1b).
- `prefix.md`, `prefix-verify.md`: small fixes on #432 before its review.
- `forklines.md`: the fork trap in the baked lines (work 1c).
- `pace-t.md`, `pace-a.md`, `pace-b.md`, `work2-design.md`: the paced comparison (work 2). Pieces A and B
  start only when the orchestrator says so: they need piece T's report.
- `ties-p0.md`, `work3-survey.md`: first measurements for work 3.
- `paddock-p0.md`, `work4-survey.md`: first measurements for work 4.
- `survey.md`: read-only surveys for works 5 to 8. `work5-survey.md`, `work7-survey.md`, `work8-survey.md`:
  what those surveys reported (claims, not yet checked by a second reader).
- `verify.md`, `skeptic.md`, `fix.md`: role briefs for the independent verifier of a build, the skeptic of
  an experiment report and the fixer of findings. Each is read with `common.md` and the job's own brief.
- `<job>-report.md`: a builder's or experimenter's report, published for its verifier or skeptic.
- `two-medicine-trace.md`, `fork-trap-survey-extract.md`: findings other briefs cite.
