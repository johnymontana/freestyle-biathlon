# Analysis of exp-holds-1 (run 51278278911, commit a65fa04)

All 8 race cells were there: rules 2 and 3, unpaced and 30, seeds 1-50 and 51-100. 20 cells of 100 seeds after joining blocks. Nothing was missing.

## Outcome in ten lines

1. **Learned tree avoidance works, but it is small.** On Rising Wolf at 30 it saves 0.82 falls a heat [0.52, 1.12], same sign in both blocks. The rule asked for 1.0, so **R1 fails at this level of knowledge**. Both pacings together give 1.00 [0.78, 1.22].
2. The saving is all repeat strikes (-1.01 at 30). First strikes do not go down. It costs no overtakes and saves 0.33 s. On Garden Wall it is about 0.1 falls; on the other three courses it changes no heat.
3. **The entry band changes a lot, and breaks both marks.** It sends 5.6 to 7.1 more riders a heat into the shortcut. Mean finish drops 0.3 s on Logan Pass, 2.0 s on Rising Wolf, 3.2 s on Numa Woods.
4. Its price: +1.53 falls on Logan Pass (falls 1.31 to 1.44 times the control), -4.2 overtakes/km on Rising Wolf (0.86 to 0.91), and on Numa Woods +0.30 falls (1.13 to 1.15) and -1.5 overtakes/km.
5. **The Logan Pass cost comes from the start, not from the shortcut.** Eight riders level with each other move to one side between the centre gate (31 m) and the first jump (71 m), and bump each other down. That adds 1.8 falls a heat.
6. **On Numa Woods the extra falls come from a few stuck riders**: in about 3 heats of 100 one rider falls in the fork 2 to 13 times running.
7. **The mind the design would ship (`payoffs` column) shows a miss in 12 of 20 cells**: all of Logan Pass, Rising Wolf and Numa Woods. It passes Lake McDonald. Garden Wall is on the line in one cell (falls 1.061) and otherwise fine.
8. Without the entrance (calculated, not raced), no cell shows a miss. But three cells are over the falls line as a point estimate, and the chance that all 20 cells pass at 400 seeds is about 2%.
9. Hazard lanes and payoffs: nothing measurable in either. Garden Wall is repaired: about 1.8 s faster than today's mind, level with the control. On Rising Wolf the redesign gives back 2.0 falls a heat of what today's mind saves.
10. Decisions: R0 does not trip, R1 fails (try `strikes`, then `marks`), **R4 off by default**, R5 off. R2, R3 and R6 are not answered by this run.

## How to read this

- Every figure is **[run]** from the scripts under "Commands", unless marked **[read]**, **[estimate]** or **[inference]**.
- Paired by seed, 95% percentile bootstrap over 100 seeds, 10,000 draws. `*` marks an interval that excludes zero. Brackets with a slash give seeds 1-50 / 51-100. "2+3" averages both rule sets per seed; "both" also averages both pacings.
- Cells share seeds, so they are not independent.
- **P400**: the chance that a mind with exactly this measured ratio passes the mark at 400 seeds. I drew 400 seeds with replacement from the 100, 4,000 times, and counted passes. It treats the measured ratio as the truth, so it is too sure near 0 and 1.
- "Miss" is used as amended (N1): the whole interval is beyond the mark, or both blocks miss. These are tuning seeds, so no mark is judged.
- The unpaced control equals the 30 control in all 1,000 heats, so there are 10 distinct control cells.

## 1. Against the control

Finish and tree falls are mind minus control. Negative is faster, or fewer.

### The mind the design would ship (`payoffs`)

| rules | pacing | course | falls: mind | control | ratio [95%] | blocks | P400 | overtakes/km: mind | control | ratio [95%] | blocks | P400 | finish, s | tree falls | reading |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | Logan Pass | 6.11 | 4.26 | 1.434 [1.264, 1.624] | 1.368 / 1.500 | 0.00 | 24.66 | 24.84 | 0.993 [0.945, 1.041] | 1.043 / 0.944 | 1.00 | -0.34 [-0.65, -0.03]* | +0.00 [+0.00, +0.00] | **falls miss** |
| 2 | unpaced | Rising Wolf | 12.60 | 13.00 | 0.969 [0.914, 1.026] | 0.980 / 0.957 | 1.00 | 33.78 | 37.15 | 0.909 [0.853, 0.969] | 0.914 / 0.905 | 0.00 | -2.35 [-2.86, -1.83]* | -0.86 [-1.48, -0.24]* | **overtakes miss** |
| 2 | unpaced | Lake McDonald | 4.60 | 4.58 | 1.004 [0.973, 1.037] | 0.989 / 1.025 | 1.00 | 21.25 | 21.18 | 1.004 [0.991, 1.016] | 1.005 / 1.003 | 1.00 | +0.00 [-0.11, +0.12] | +0.00 [+0.00, +0.00] |  |
| 2 | unpaced | Garden Wall | 3.85 | 3.63 | 1.061 [0.992, 1.136] | 1.133 / 0.989 | 0.29 | 23.55 | 23.50 | 1.002 [0.978, 1.028] | 1.026 / 0.979 | 1.00 | +0.00 [-0.28, +0.28] | +0.16 [-0.06, +0.38] | falls over the line, not shown |
| 2 | unpaced | Numa Woods | 3.15 | 2.76 | 1.141 [0.974, 1.357] | 1.231 / 1.062 | 0.02 | 25.84 | 28.45 | 0.908 [0.880, 0.938] | 0.914 / 0.902 | 0.00 | -3.38 [-3.73, -3.02]* | +0.00 [+0.00, +0.00] | **falls miss**, **overtakes miss** |
| 2 | 30 | Logan Pass | 5.57 | 4.26 | 1.308 [1.167, 1.465] | 1.321 / 1.294 | 0.00 | 24.27 | 24.84 | 0.977 [0.927, 1.031] | 1.012 / 0.944 | 0.98 | -0.43 [-0.70, -0.16]* | +0.00 [+0.00, +0.00] | **falls miss** |
| 2 | 30 | Rising Wolf | 12.66 | 13.00 | 0.974 [0.917, 1.032] | 0.956 / 0.992 | 1.00 | 33.64 | 37.15 | 0.906 [0.851, 0.964] | 0.903 / 0.909 | 0.00 | -2.37 [-2.89, -1.85]* | -0.89 [-1.50, -0.29]* | **overtakes miss** |
| 2 | 30 | Lake McDonald | 4.57 | 4.58 | 0.998 [0.965, 1.031] | 1.004 / 0.990 | 1.00 | 21.19 | 21.18 | 1.001 [0.989, 1.013] | 1.001 / 1.000 | 1.00 | +0.03 [-0.06, +0.14] | +0.00 [+0.00, +0.00] |  |
| 2 | 30 | Garden Wall | 3.77 | 3.63 | 1.039 [0.977, 1.101] | 1.056 / 1.022 | 0.77 | 23.84 | 23.50 | 1.015 [0.990, 1.043] | 1.031 / 0.999 | 1.00 | -0.10 [-0.33, +0.13] | +0.11 [-0.07, +0.29] |  |
| 2 | 30 | Numa Woods | 3.13 | 2.76 | 1.134 [0.968, 1.348] | 1.208 / 1.068 | 0.03 | 25.91 | 28.45 | 0.911 [0.884, 0.939] | 0.916 / 0.906 | 0.00 | -3.23 [-3.59, -2.86]* | -0.01 [-0.03, +0.00] | **falls miss**, **overtakes miss** |
| 3 | unpaced | Logan Pass | 6.03 | 4.20 | 1.436 [1.276, 1.607] | 1.318 / 1.562 | 0.00 | 27.41 | 26.50 | 1.034 [0.982, 1.088] | 1.048 / 1.021 | 1.00 | -0.22 [-0.44, -0.01]* | +0.00 [+0.00, +0.00] | **falls miss** |
| 3 | unpaced | Rising Wolf | 11.37 | 12.01 | 0.947 [0.894, 1.002] | 0.998 / 0.897 | 1.00 | 32.91 | 38.26 | 0.860 [0.819, 0.903] | 0.863 / 0.857 | 0.00 | -2.64 [-3.07, -2.21]* | -1.01 [-1.59, -0.43]* | **overtakes miss** |
| 3 | unpaced | Lake McDonald | 4.62 | 4.58 | 1.009 [0.972, 1.049] | 0.996 / 1.025 | 1.00 | 22.11 | 22.02 | 1.004 [0.991, 1.018] | 1.015 / 0.993 | 1.00 | +0.01 [-0.06, +0.07] | +0.00 [+0.00, +0.00] |  |
| 3 | unpaced | Garden Wall | 3.18 | 3.44 | 0.924 [0.848, 1.000] | 0.916 / 0.934 | 1.00 | 24.55 | 24.40 | 1.006 [0.989, 1.024] | 0.997 / 1.016 | 1.00 | -0.20 [-0.43, +0.03] | -0.20 [-0.41, -0.01]* |  |
| 3 | unpaced | Numa Woods | 2.92 | 2.53 | 1.154 [1.015, 1.329] | 1.192 / 1.120 | 0.00 | 27.39 | 28.41 | 0.964 [0.941, 0.989] | 0.975 / 0.954 | 0.99 | -2.93 [-3.19, -2.66]* | +0.03 [+0.00, +0.07] | **falls miss** |
| 3 | 30 | Logan Pass | 5.60 | 4.20 | 1.333 [1.194, 1.483] | 1.313 / 1.355 | 0.00 | 25.97 | 26.50 | 0.980 [0.926, 1.036] | 0.972 / 0.987 | 0.99 | -0.46 [-0.66, -0.26]* | +0.00 [+0.00, +0.00] | **falls miss** |
| 3 | 30 | Rising Wolf | 11.49 | 12.01 | 0.957 [0.903, 1.011] | 1.012 / 0.904 | 1.00 | 32.96 | 38.26 | 0.861 [0.818, 0.906] | 0.860 / 0.863 | 0.00 | -2.59 [-3.02, -2.16]* | -0.89 [-1.48, -0.32]* | **overtakes miss** |
| 3 | 30 | Lake McDonald | 4.66 | 4.58 | 1.017 [0.988, 1.049] | 1.027 / 1.005 | 1.00 | 21.86 | 22.02 | 0.993 [0.984, 1.001] | 0.997 / 0.988 | 1.00 | +0.01 [-0.04, +0.07] | +0.00 [+0.00, +0.00] |  |
| 3 | 30 | Garden Wall | 3.30 | 3.44 | 0.959 [0.882, 1.038] | 0.933 / 0.988 | 1.00 | 24.68 | 24.40 | 1.012 [0.995, 1.032] | 1.011 / 1.013 | 1.00 | -0.12 [-0.30, +0.06] | -0.09 [-0.29, +0.10] |  |
| 3 | 30 | Numa Woods | 2.91 | 2.53 | 1.150 [1.014, 1.322] | 1.225 / 1.083 | 0.00 | 27.52 | 28.41 | 0.969 [0.944, 0.996] | 0.984 / 0.953 | 1.00 | -2.90 [-3.16, -2.63]* | +0.02 [+0.00, +0.05] | **falls miss** |

### The candidate (`mind`)

| rules | pacing | course | falls: mind | control | ratio [95%] | blocks | P400 | overtakes/km: mind | control | ratio [95%] | blocks | P400 | finish, s | tree falls | reading |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | Logan Pass | 6.05 | 4.26 | 1.420 [1.254, 1.607] | 1.321 / 1.519 | 0.00 | 24.48 | 24.84 | 0.985 [0.940, 1.030] | 1.026 / 0.946 | 1.00 | -0.31 [-0.61, -0.01]* | +0.00 [+0.00, +0.00] | **falls miss** |
| 2 | unpaced | Rising Wolf | 12.28 | 13.00 | 0.945 [0.892, 1.001] | 0.923 / 0.967 | 1.00 | 31.63 | 37.15 | 0.851 [0.798, 0.909] | 0.850 / 0.853 | 0.00 | -2.58 [-3.11, -2.04]* | -1.24 [-1.85, -0.62]* | **overtakes miss** |
| 2 | unpaced | Lake McDonald | 4.40 | 4.58 | 0.961 [0.893, 1.027] | 0.996 / 0.914 | 1.00 | 20.80 | 21.18 | 0.982 [0.955, 1.009] | 0.971 / 0.994 | 1.00 | -0.17 [-0.41, +0.07] | +0.00 [+0.00, +0.00] |  |
| 2 | unpaced | Garden Wall | 3.63 | 3.63 | 1.000 [0.906, 1.104] | 0.983 / 1.016 | 0.97 | 23.36 | 23.50 | 0.994 [0.955, 1.035] | 0.990 / 0.999 | 1.00 | +0.00 [-0.44, +0.44] | -0.03 [-0.36, +0.29] |  |
| 2 | unpaced | Numa Woods | 3.16 | 2.76 | 1.145 [0.993, 1.318] | 1.131 / 1.158 | 0.01 | 25.27 | 28.45 | 0.888 [0.859, 0.919] | 0.879 / 0.898 | 0.00 | -3.24 [-3.61, -2.89]* | -0.01 [-0.03, +0.00] | **falls miss**, **overtakes miss** |
| 2 | 30 | Logan Pass | 5.58 | 4.26 | 1.310 [1.178, 1.459] | 1.302 / 1.318 | 0.00 | 23.95 | 24.84 | 0.964 [0.914, 1.018] | 0.991 / 0.938 | 0.86 | -0.47 [-0.77, -0.18]* | +0.00 [+0.00, +0.00] | **falls miss** |
| 2 | 30 | Rising Wolf | 12.47 | 13.00 | 0.959 [0.902, 1.017] | 0.923 / 0.997 | 1.00 | 32.44 | 37.15 | 0.873 [0.821, 0.931] | 0.866 / 0.882 | 0.00 | -2.39 [-2.91, -1.86]* | -1.08 [-1.73, -0.43]* | **overtakes miss** |
| 2 | 30 | Lake McDonald | 4.79 | 4.58 | 1.046 [0.968, 1.139] | 1.023 / 1.076 | 0.58 | 21.11 | 21.18 | 0.997 [0.968, 1.027] | 0.984 / 1.010 | 1.00 | +0.04 [-0.18, +0.26] | +0.00 [+0.00, +0.00] |  |
| 2 | 30 | Garden Wall | 3.75 | 3.63 | 1.033 [0.910, 1.171] | 1.117 / 0.951 | 0.69 | 23.44 | 23.50 | 0.998 [0.957, 1.043] | 0.991 / 1.004 | 1.00 | -0.24 [-0.70, +0.20] | +0.15 [-0.20, +0.50] |  |
| 2 | 30 | Numa Woods | 2.93 | 2.76 | 1.062 [0.929, 1.220] | 1.062 / 1.062 | 0.38 | 25.55 | 28.45 | 0.898 [0.872, 0.926] | 0.899 / 0.898 | 0.00 | -3.23 [-3.59, -2.87]* | -0.01 [-0.05, +0.02] | **falls miss**, **overtakes miss** |
| 3 | unpaced | Logan Pass | 6.25 | 4.20 | 1.488 [1.320, 1.666] | 1.341 / 1.645 | 0.00 | 27.36 | 26.50 | 1.032 [0.981, 1.086] | 1.042 / 1.022 | 1.00 | -0.24 [-0.46, -0.02]* | +0.00 [+0.00, +0.00] | **falls miss** |
| 3 | unpaced | Rising Wolf | 11.47 | 12.01 | 0.955 [0.898, 1.013] | 1.002 / 0.910 | 1.00 | 33.16 | 38.26 | 0.867 [0.826, 0.909] | 0.864 / 0.869 | 0.00 | -2.45 [-2.87, -2.02]* | -0.81 [-1.46, -0.19]* | **overtakes miss** |
| 3 | unpaced | Lake McDonald | 4.33 | 4.58 | 0.945 [0.885, 1.004] | 0.961 / 0.925 | 1.00 | 21.37 | 22.02 | 0.970 [0.953, 0.987] | 0.974 / 0.967 | 1.00 | -0.09 [-0.20, +0.02] | +0.00 [+0.00, +0.00] |  |
| 3 | unpaced | Garden Wall | 3.23 | 3.44 | 0.939 [0.817, 1.077] | 0.893 / 0.988 | 1.00 | 24.00 | 24.40 | 0.984 [0.942, 1.027] | 0.968 / 1.000 | 1.00 | -0.34 [-0.70, +0.03] | -0.02 [-0.35, +0.29] |  |
| 3 | unpaced | Numa Woods | 2.73 | 2.53 | 1.079 [0.936, 1.259] | 1.183 / 0.985 | 0.24 | 26.95 | 28.41 | 0.949 [0.918, 0.978] | 0.976 / 0.921 | 0.44 | -3.02 [-3.30, -2.73]* | +0.01 [-0.02, +0.05] | falls over the line, not shown, overtakes under the line, not shown |
| 3 | 30 | Logan Pass | 5.59 | 4.20 | 1.331 [1.199, 1.474] | 1.313 / 1.350 | 0.00 | 25.76 | 26.50 | 0.972 [0.918, 1.030] | 0.972 / 0.972 | 0.94 | -0.43 [-0.64, -0.22]* | +0.00 [+0.00, +0.00] | **falls miss** |
| 3 | 30 | Rising Wolf | 11.61 | 12.01 | 0.967 [0.913, 1.021] | 1.009 / 0.927 | 1.00 | 32.68 | 38.26 | 0.854 [0.811, 0.899] | 0.878 / 0.829 | 0.00 | -2.60 [-3.01, -2.16]* | -0.64 [-1.19, -0.10]* | **overtakes miss** |
| 3 | 30 | Lake McDonald | 4.50 | 4.58 | 0.983 [0.913, 1.060] | 0.988 / 0.975 | 1.00 | 21.47 | 22.02 | 0.975 [0.955, 0.995] | 0.991 / 0.960 | 1.00 | -0.05 [-0.16, +0.05] | +0.00 [+0.00, +0.00] |  |
| 3 | 30 | Garden Wall | 3.21 | 3.44 | 0.933 [0.822, 1.062] | 0.933 / 0.934 | 1.00 | 24.26 | 24.40 | 0.994 [0.959, 1.031] | 0.963 / 1.026 | 1.00 | -0.33 [-0.66, +0.00] | -0.07 [-0.36, +0.22] |  |
| 3 | 30 | Numa Woods | 2.69 | 2.53 | 1.063 [0.941, 1.225] | 1.175 / 0.962 | 0.37 | 27.25 | 28.41 | 0.960 [0.933, 0.987] | 0.983 / 0.935 | 0.91 | -2.98 [-3.25, -2.70]* | +0.00 [-0.03, +0.03] | falls over the line, not shown |

### Today's mind (`present`)

| rules | pacing | course | falls: mind | control | ratio [95%] | blocks | P400 | overtakes/km: mind | control | ratio [95%] | blocks | P400 | finish, s | tree falls | reading |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | Logan Pass | 4.11 | 4.26 | 0.965 [0.898, 1.037] | 0.943 / 0.986 | 1.00 | 23.52 | 24.84 | 0.947 [0.916, 0.978] | 0.979 / 0.917 | 0.35 | -0.95 [-1.17, -0.72]* | +0.00 [+0.00, +0.00] | overtakes under the line, not shown |
| 2 | unpaced | Rising Wolf | 10.32 | 13.00 | 0.794 [0.743, 0.850] | 0.812 / 0.774 | 1.00 | 35.51 | 37.15 | 0.956 [0.903, 1.014] | 0.880 / 1.036 | 0.66 | -0.69 [-1.16, -0.22]* | -2.73 [-3.39, -2.05]* |  |
| 2 | unpaced | Lake McDonald | 4.79 | 4.58 | 1.046 [0.977, 1.121] | 1.023 / 1.076 | 0.60 | 21.71 | 21.18 | 1.025 [0.989, 1.060] | 1.010 / 1.040 | 1.00 | -0.01 [-0.26, +0.24] | +0.00 [+0.00, +0.00] |  |
| 2 | unpaced | Garden Wall | 4.56 | 3.63 | 1.256 [1.117, 1.410] | 1.311 / 1.202 | 0.00 | 21.90 | 23.50 | 0.932 [0.885, 0.983] | 0.917 / 0.948 | 0.08 | +1.71 [+1.17, +2.23]* | +0.93 [+0.53, +1.32]* | **falls miss**, **overtakes miss** |
| 2 | unpaced | Numa Woods | 2.94 | 2.76 | 1.065 [0.951, 1.194] | 1.115 / 1.021 | 0.30 | 27.53 | 28.45 | 0.968 [0.929, 1.007] | 0.978 / 0.957 | 0.96 | -0.27 [-0.64, +0.09] | +0.00 [-0.04, +0.04] | falls over the line, not shown |
| 2 | 30 | Logan Pass | 4.20 | 4.26 | 0.986 [0.916, 1.060] | 0.972 / 1.000 | 1.00 | 23.48 | 24.84 | 0.945 [0.909, 0.981] | 0.991 / 0.901 | 0.29 | -0.92 [-1.17, -0.67]* | +0.00 [+0.00, +0.00] | overtakes under the line, not shown |
| 2 | 30 | Rising Wolf | 10.77 | 13.00 | 0.828 [0.780, 0.881] | 0.824 / 0.833 | 1.00 | 35.33 | 37.15 | 0.951 [0.899, 1.006] | 0.897 / 1.009 | 0.53 | -0.57 [-0.99, -0.15]* | -2.36 [-2.98, -1.74]* |  |
| 2 | 30 | Lake McDonald | 4.88 | 4.58 | 1.066 [0.975, 1.167] | 1.084 / 1.041 | 0.27 | 21.59 | 21.18 | 1.019 [0.987, 1.053] | 1.014 / 1.025 | 1.00 | -0.20 [-0.45, +0.04] | +0.00 [+0.00, +0.00] | falls over the line, not shown |
| 2 | 30 | Garden Wall | 4.40 | 3.63 | 1.212 [1.075, 1.367] | 1.222 / 1.202 | 0.00 | 22.03 | 23.50 | 0.938 [0.891, 0.986] | 0.894 / 0.981 | 0.14 | +1.42 [+0.96, +1.86]* | +0.85 [+0.45, +1.27]* | **falls miss**, overtakes under the line, not shown |
| 2 | 30 | Numa Woods | 2.88 | 2.76 | 1.043 [0.927, 1.172] | 1.054 / 1.034 | 0.57 | 28.41 | 28.45 | 0.999 [0.957, 1.041] | 1.009 / 0.988 | 1.00 | -0.01 [-0.38, +0.36] | -0.02 [-0.05, +0.00] |  |
| 3 | unpaced | Logan Pass | 4.19 | 4.20 | 0.998 [0.933, 1.065] | 0.940 / 1.059 | 1.00 | 26.45 | 26.50 | 0.998 [0.967, 1.031] | 1.006 / 0.990 | 1.00 | -0.66 [-0.84, -0.47]* | +0.00 [+0.00, +0.00] |  |
| 3 | unpaced | Rising Wolf | 9.64 | 12.01 | 0.803 [0.749, 0.859] | 0.840 / 0.767 | 1.00 | 36.11 | 38.26 | 0.944 [0.901, 0.988] | 0.946 / 0.941 | 0.28 | -0.87 [-1.29, -0.46]* | -2.55 [-3.16, -1.95]* | **overtakes miss** |
| 3 | unpaced | Lake McDonald | 4.49 | 4.58 | 0.980 [0.913, 1.050] | 1.008 / 0.945 | 1.00 | 21.92 | 22.02 | 0.995 [0.972, 1.020] | 1.000 / 0.990 | 1.00 | -0.13 [-0.28, +0.01] | +0.00 [+0.00, +0.00] |  |
| 3 | unpaced | Garden Wall | 4.21 | 3.44 | 1.224 [1.062, 1.418] | 1.191 / 1.259 | 0.00 | 22.89 | 24.40 | 0.938 [0.898, 0.979] | 0.923 / 0.954 | 0.13 | +1.70 [+1.25, +2.15]* | +1.01 [+0.61, +1.42]* | **falls miss**, overtakes under the line, not shown |
| 3 | unpaced | Numa Woods | 2.60 | 2.53 | 1.028 [0.929, 1.131] | 1.075 / 0.985 | 0.81 | 28.50 | 28.41 | 1.003 [0.973, 1.034] | 1.025 / 0.981 | 1.00 | +0.02 [-0.28, +0.31] | +0.01 [-0.02, +0.04] |  |
| 3 | 30 | Logan Pass | 4.35 | 4.20 | 1.036 [0.976, 1.099] | 1.037 / 1.034 | 0.82 | 26.21 | 26.50 | 0.989 [0.955, 1.024] | 1.012 / 0.965 | 1.00 | -0.61 [-0.76, -0.46]* | +0.00 [+0.00, +0.00] |  |
| 3 | 30 | Rising Wolf | 9.49 | 12.01 | 0.790 [0.737, 0.845] | 0.840 / 0.743 | 1.00 | 36.46 | 38.26 | 0.953 [0.906, 1.002] | 0.944 / 0.962 | 0.59 | -0.79 [-1.19, -0.38]* | -2.52 [-3.16, -1.91]* |  |
| 3 | 30 | Lake McDonald | 4.62 | 4.58 | 1.009 [0.932, 1.094] | 1.012 / 1.005 | 0.98 | 21.94 | 22.02 | 0.996 [0.976, 1.017] | 0.997 / 0.995 | 1.00 | -0.12 [-0.26, +0.03] | +0.00 [+0.00, +0.00] |  |
| 3 | 30 | Garden Wall | 4.12 | 3.44 | 1.198 [1.047, 1.372] | 1.270 / 1.120 | 0.00 | 22.86 | 24.40 | 0.937 [0.894, 0.981] | 0.927 / 0.947 | 0.13 | +1.77 [+1.35, +2.19]* | +0.83 [+0.42, +1.23]* | **falls miss**, **overtakes miss** |
| 3 | 30 | Numa Woods | 2.46 | 2.53 | 0.972 [0.888, 1.062] | 0.975 / 0.970 | 1.00 | 27.86 | 28.41 | 0.981 [0.952, 1.012] | 0.999 / 0.962 | 1.00 | -0.03 [-0.33, +0.27] | -0.01 [-0.03, +0.00] |  |

Cells at risk:

- **`payoffs`**: falls on Logan Pass (4 of 4) and Numa Woods (4 of 4, by both blocks missing; only the rules 3 intervals exclude 1.00, and none lies wholly above 1.05). Overtakes on Rising Wolf (4 of 4) and on Numa Woods under rules 2 (2 of 2). Garden Wall falls, rules 2 unpaced: over as a point estimate, not shown.
- **`mind`**: the same picture. On Numa Woods it is a little lower in falls and also a little lower in overtakes.
- **`present`**: falls on Garden Wall (4 of 4, 1.20 to 1.26), and overtakes there are under 0.95 in all four (0.932 to 0.938). Near the line: Logan Pass overtakes under rules 2 (0.947, 0.945), Rising Wolf overtakes under rules 3 unpaced (0.944), Lake McDonald falls at rules 2, 30 (1.066), Numa Woods falls at rules 2 unpaced (1.065).

## 2. Learned trunks (candidate minus `trunks`; negative falls = the feature helps)

Both sides act on payoffs. Logan Pass, Lake McDonald and Numa Woods: identical in 1,200 of 1,200 heats. Rising Wolf: 6 of 400 heats identical. Garden Wall: 236 of 400.

| course | rules | pacing | falls (blocks) | tree falls | repeat tree falls | overtakes/km | finish, s |
|---|---|---|---|---|---|---|---|
| Rising Wolf | 2 | unpaced | -1.11 [-1.59, -0.65]* (-1.28 / -0.94) | -1.17 [-1.60, -0.76]* | -1.18 [-1.54, -0.82]* | -0.17 [-0.93, +0.57] | -0.31 [-0.48, -0.14]* |
| Rising Wolf | 2 | 30 | -0.85 [-1.31, -0.37]* (-1.16 / -0.54) | -0.88 [-1.34, -0.42]* | -1.02 [-1.43, -0.59]* | +0.31 [-0.53, +1.19] | -0.31 [-0.54, -0.07]* |
| Rising Wolf | 3 | unpaced | -1.23 [-1.60, -0.87]* (-1.54 / -0.92) | -1.23 [-1.61, -0.85]* | -1.31 [-1.68, -0.95]* | -0.08 [-0.58, +0.45] | -0.38 [-0.55, -0.21]* |
| Rising Wolf | 3 | 30 | -0.80 [-1.17, -0.43]* (-0.66 / -0.94) | -0.82 [-1.19, -0.45]* | -1.00 [-1.38, -0.62]* | -0.11 [-0.59, +0.34] | -0.36 [-0.52, -0.20]* |
| Rising Wolf | 2+3 | 30 | **-0.82 [-1.12, -0.52]* (-0.91 / -0.74)** | **-0.85 [-1.13, -0.56]*** | **-1.01 [-1.29, -0.72]*** | **+0.10 [-0.39, +0.61]** | **-0.33 [-0.48, -0.19]*** |
| Rising Wolf | 2+3 | both | **-1.00 [-1.22, -0.78]* (-1.16 / -0.83)** | **-1.02 [-1.24, -0.81]*** | **-1.13 [-1.35, -0.92]*** | **-0.01 [-0.35, +0.34]** | **-0.34 [-0.44, -0.24]*** |
| Garden Wall | 2 | unpaced | -0.21 [-0.35, -0.08]* (-0.22 / -0.20) | -0.19 [-0.33, -0.06]* | -0.15 [-0.26, -0.06]* | +0.16 [-0.14, +0.42] | -0.05 [-0.17, +0.06] |
| Garden Wall | 2 | 30 | -0.05 [-0.21, +0.11] (+0.04 / -0.14) | +0.00 [-0.10, +0.09] | -0.06 [-0.12, +0.00] | -0.11 [-0.34, +0.11] | +0.02 [-0.10, +0.14] |
| Garden Wall | 3 | unpaced | -0.22 [-0.38, -0.08]* (-0.10 / -0.34) | -0.20 [-0.33, -0.09]* | -0.19 [-0.29, -0.10]* | -0.05 [-0.27, +0.16] | -0.04 [-0.14, +0.07] |
| Garden Wall | 3 | 30 | -0.10 [-0.20, -0.01]* (+0.00 / -0.20) | -0.09 [-0.16, -0.03]* | -0.07 [-0.14, -0.01]* | +0.10 [-0.08, +0.29] | -0.05 [-0.15, +0.03] |
| Garden Wall | 2+3 | 30 | **-0.07 [-0.17, +0.01] (+0.02 / -0.17)** | **-0.04 [-0.10, +0.01]** | **-0.07 [-0.11, -0.02]*** | **-0.01 [-0.14, +0.13]** | **-0.02 [-0.10, +0.06]** |
| Garden Wall | 2+3 | both | **-0.14 [-0.21, -0.08]* (-0.07 / -0.22)** | **-0.12 [-0.17, -0.07]*** | **-0.12 [-0.16, -0.08]*** | **+0.02 [-0.09, +0.14]** | **-0.03 [-0.09, +0.03]** |

- **The test set before the run.** At 30 the saving is 0.82, below about 1. So private witnessing within 80 m is not enough by that rule. Resampled, the 30 figure reaches 1.0 in 13% of draws.
- The two pacings differ (1.17 unpaced, 0.82 at 30), but the intervals overlap.
- Against the studies [read, brief]: 2.0 fewer when control riders saw the strike within 120 m, 2.8 when full minds all heard of every strike. This gives 0.8 to 1.0.
- 25 of 40 intervals here are clear, 15 in both blocks. That is not chance.

Repeat tree falls a heat, Rising Wolf (control / arm `trunks` / candidate / `payoffs` / today):

| rules | pacing | control | trunks | candidate | payoffs | today | candidate minus control |
|---|---|---|---|---|---|---|---|
| 2 | unpaced | 5.56 | 5.57 | 4.39 | 4.46 | 3.61 | -1.17 [-1.71, -0.63]* |
| 2 | 30 | 5.56 | 5.44 | 4.42 | 4.50 | 3.72 | -1.14 [-1.70, -0.59]* |
| 3 | unpaced | 5.53 | 5.88 | 4.57 | 4.41 | 3.38 | -0.96 [-1.58, -0.37]* |
| 3 | 30 | 5.53 | 5.74 | 4.74 | 4.54 | 3.35 | -0.79 [-1.37, -0.23]* |

### What is still to win on Rising Wolf (candidate, four cells averaged)

| Tree falls that remain | a heat |
|---|---|
| All | 9.34 |
| First strikes, which no knowledge of this heat can prevent | 4.81 [4.68, 4.93] |
| At a trunk struck earlier by anyone | 4.53 |
| ... of those, an earlier strike that caused a fall (from the fall events) | 4.29 [4.07, 4.50] |
| ... of those, only strikes without a fall came before (by subtraction) | 0.24 [0.20, 0.28] |
| At a trunk the same rider had fallen at before | 0.00 in 400 heats |

So half of the remaining tree falls are out of reach, and a rider's own strikes teach nothing it can use in the same heat.

**Three trunks make up 90% of the repeats**: 1669 m (1.83 a heat), 1382 m (1.34) and 1129 m (0.71). The one at 1669 m stands 23 m after the third fork rejoins (1646 m). A rider in the fork cannot see it, or a mark at it.

How many repeats could be avoided. **All [estimate]; the next experiment races these:**

| Way of learning | Repeats it could reach | Likely extra saving |
|---|---|---|
| (a) A mark seen within 80 m on the approach | 2.1 a heat | about 1.0 to 1.8 |
| (b) At once, when anyone strikes | 3.7 a heat | about 2 by the study, 2.2 to 3.3 by success rate |

- "Reach" means the first fall there was at least 1.5 s earlier and the trunk is on the piste. For (a) the rider must also have been on the piste 50 m before it. The answer is the same at 20, 30 and 50 m. The gap from (a) to (b) is almost all the trunk at 1669 m.
- Success rate: repeats where a rider probably saw the earlier fall (1.5 to 2.5 s before) went from 1.28 to 0.46 a heat with trunk rows, so about 64% were avoided. The study with everyone told avoided 88% [read]. I used 0.6 to 0.88, and lowered (a) at the bottom because its notice is shorter.
- The 1.5 s is my choice. With 1.0 or 2.0 s the reach is 2.1 for (a) and 3.6 to 3.8 for (b).
- Dodging one tree can lead to another fall. The study's net saving with everyone told was 2.8, so (b) adds about 2 to what this run has.

On Garden Wall only 0.18 repeats a heat are left. There is nothing to win there.

## 3. The entry band (candidate minus `entry`; positive falls = the feature costs)

Lake McDonald and Garden Wall: 800 of 800 heats identical, as they should be. Elsewhere none is. Of the 48 single-cell intervals for shortcuts, finish, falls and overtakes, 36 are clear, 31 in both blocks.

| course | rules | pacing | shortcuts | finish, s | falls (blocks) | overtakes/km (blocks) | shoves |
|---|---|---|---|---|---|---|---|
| Logan Pass | 2 | unpaced | +6.41 [+6.24, +6.58]* | -0.25 [-0.56, +0.06] | +1.70 [+1.07, +2.36]* (+1.32 / +2.08) | +0.29 [-0.87, +1.46] (+0.58 / +0.00) | +0.88 [-0.66, +2.43] |
| Logan Pass | 2 | 30 | +6.41 [+6.23, +6.59]* | -0.40 [-0.70, -0.11]* | +1.25 [+0.76, +1.75]* (+1.22 / +1.28) | -0.17 [-1.38, +1.08] (-0.09 / -0.24) | +1.50 [-0.08, +3.10] |
| Logan Pass | 3 | unpaced | +6.41 [+6.24, +6.58]* | -0.15 [-0.37, +0.05] | +1.90 [+1.27, +2.53]* (+1.50 / +2.30) | +0.88 [-0.47, +2.23] (+1.71 / +0.04) | +1.64 [+0.26, +3.02]* |
| Logan Pass | 3 | 30 | +6.41 [+6.23, +6.59]* | -0.43 [-0.65, -0.21]* | +1.28 [+0.77, +1.80]* (+1.38 / +1.18) | -0.70 [-2.24, +0.89] (-0.37 / -1.03) | +1.33 [-0.21, +2.88] |
| Logan Pass | 2+3 | 30 | **+6.41 [+6.23, +6.59]*** | **-0.41 [-0.64, -0.20]*** | **+1.26 [+0.80, +1.75]* (+1.30 / +1.23)** | **-0.43 [-1.67, +0.82] (-0.23 / -0.64)** | **+1.42 [+0.19, +2.67]*** |
| Logan Pass | 2+3 | both | **+6.41 [+6.24, +6.58]*** | **-0.31 [-0.49, -0.13]*** | **+1.53 [+1.08, +1.99]* (+1.35 / +1.71)** | **+0.07 [-0.97, +1.12] (+0.46 / -0.31)** | **+1.34 [+0.35, +2.35]*** |
| Rising Wolf | 2 | unpaced | +5.65 [+5.40, +5.91]* | -1.94 [-2.43, -1.44]* | +0.63 [-0.01, +1.29] (+0.68 / +0.58) | -4.08 [-6.19, -1.97]* (-2.56 / -5.60) | +4.03 [+2.14, +5.94]* |
| Rising Wolf | 2 | 30 | +5.60 [+5.35, +5.86]* | -1.68 [-2.18, -1.18]* | +1.28 [+0.62, +1.93]* (+1.40 / +1.16) | -3.53 [-5.58, -1.52]* (-3.94 / -3.11) | +4.81 [+3.14, +6.41]* |
| Rising Wolf | 3 | unpaced | +5.65 [+5.40, +5.91]* | -2.06 [-2.46, -1.64]* | +0.12 [-0.52, +0.76] (+0.92 / -0.68) | -4.22 [-5.90, -2.54]* (-4.12 / -4.31) | +3.45 [+1.95, +4.96]* |
| Rising Wolf | 3 | 30 | +5.60 [+5.35, +5.86]* | -2.38 [-2.78, -1.96]* | +0.22 [-0.47, +0.90] (+0.60 / -0.16) | -5.13 [-7.02, -3.29]* (-4.48 / -5.78) | +3.46 [+2.16, +4.82]* |
| Rising Wolf | 2+3 | 30 | **+5.60 [+5.35, +5.86]*** | **-2.03 [-2.41, -1.64]*** | **+0.75 [+0.21, +1.30]* (+1.00 / +0.50)** | **-4.33 [-5.93, -2.79]* (-4.21 / -4.44)** | **+4.13 [+2.86, +5.39]*** |
| Rising Wolf | 2+3 | both | **+5.62 [+5.38, +5.88]*** | **-2.01 [-2.34, -1.68]*** | **+0.56 [+0.12, +1.01]* (+0.90 / +0.23)** | **-4.24 [-5.69, -2.82]* (-3.77 / -4.70)** | **+3.94 [+2.74, +5.12]*** |
| Numa Woods | 2 | unpaced | +7.06 [+6.88, +7.24]* | -3.21 [-3.56, -2.86]* | +0.50 [+0.07, +1.01]* (+0.52 / +0.48) | -1.69 [-2.42, -0.95]* (-1.41 / -1.97) | -1.53 [-2.50, -0.56]* |
| Numa Woods | 2 | 30 | +7.05 [+6.86, +7.23]* | -3.50 [-3.82, -3.19]* | +0.26 [-0.09, +0.66] (+0.16 / +0.36) | -2.47 [-3.25, -1.69]* (-2.78 / -2.16) | -1.14 [-2.27, +0.04] |
| Numa Woods | 3 | unpaced | +6.33 [+6.11, +6.55]* | -2.99 [-3.26, -2.70]* | +0.22 [-0.13, +0.65] (+0.48 / -0.04) | -0.99 [-1.71, -0.28]* (-0.59 / -1.39) | +0.67 [-0.21, +1.57] |
| Numa Woods | 3 | 30 | +6.39 [+6.16, +6.61]* | -2.92 [-3.19, -2.65]* | +0.22 [-0.10, +0.61] (+0.48 / -0.04) | -0.68 [-1.30, -0.06]* (-0.68 / -0.67) | +1.27 [+0.34, +2.19]* |
| Numa Woods | 2+3 | 30 | **+6.72 [+6.58, +6.86]*** | **-3.21 [-3.46, -2.97]*** | **+0.24 [+0.03, +0.48]* (+0.32 / +0.16)** | **-1.57 [-2.08, -1.06]* (-1.73 / -1.42)** | **+0.07 [-0.69, +0.84]** |
| Numa Woods | 2+3 | both | **+6.71 [+6.58, +6.83]*** | **-3.16 [-3.39, -2.92]*** | **+0.30 [+0.07, +0.56]* (+0.41 / +0.19)** | **-1.46 [-1.90, -1.01]* (-1.36 / -1.55)** | **-0.18 [-0.79, +0.44]** |

| course | rules | pacing | balance falls (blocks) | knockdowns (blocks) | tree falls (blocks) |
|---|---|---|---|---|---|
| Logan Pass | 2 | unpaced | +2.53 [+2.02, +3.05]* (+2.28 / +2.78) | -0.83 [-1.20, -0.46]* (-0.96 / -0.70) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) |
| Logan Pass | 2 | 30 | +1.97 [+1.57, +2.39]* (+1.80 / +2.14) | -0.72 [-1.06, -0.37]* (-0.58 / -0.86) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) |
| Logan Pass | 3 | unpaced | +2.53 [+2.02, +3.06]* (+2.30 / +2.76) | -0.63 [-1.02, -0.24]* (-0.80 / -0.46) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) |
| Logan Pass | 3 | 30 | +2.01 [+1.61, +2.43]* (+1.90 / +2.12) | -0.73 [-1.08, -0.38]* (-0.52 / -0.94) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) |
| Logan Pass | 2+3 | 30 | **+1.99 [+1.59, +2.41]* (+1.85 / +2.13)** | **-0.72 [-1.02, -0.42]* (-0.55 / -0.90)** | **+0.00 [+0.00, +0.00] (+0.00 / +0.00)** |
| Logan Pass | 2+3 | both | **+2.26 [+1.88, +2.65]* (+2.07 / +2.45)** | **-0.73 [-0.98, -0.47]* (-0.71 / -0.74)** | **+0.00 [+0.00, +0.00] (+0.00 / +0.00)** |
| Rising Wolf | 2 | unpaced | +0.22 [-0.04, +0.49] (+0.10 / +0.34) | +0.17 [-0.20, +0.53] (+0.62 / -0.28) | +0.24 [-0.35, +0.83] (-0.04 / +0.52) |
| Rising Wolf | 2 | 30 | +0.26 [+0.02, +0.52]* (+0.18 / +0.34) | +0.36 [-0.03, +0.74] (+0.66 / +0.06) | +0.66 [+0.09, +1.24]* (+0.56 / +0.76) |
| Rising Wolf | 3 | unpaced | +0.14 [-0.12, +0.41] (+0.04 / +0.24) | +0.14 [-0.22, +0.49] (+0.58 / -0.30) | -0.16 [-0.68, +0.36] (+0.30 / -0.62) |
| Rising Wolf | 3 | 30 | +0.18 [-0.05, +0.43] (+0.14 / +0.22) | +0.20 [-0.13, +0.52] (+0.58 / -0.18) | -0.16 [-0.72, +0.40] (-0.12 / -0.20) |
| Rising Wolf | 2+3 | 30 | **+0.22 [-0.01, +0.47] (+0.16 / +0.28)** | **+0.28 [-0.04, +0.59] (+0.62 / -0.06)** | **+0.25 [-0.18, +0.69] (+0.22 / +0.28)** |
| Rising Wolf | 2+3 | both | **+0.20 [-0.04, +0.45] (+0.12 / +0.28)** | **+0.22 [-0.07, +0.51] (+0.61 / -0.17)** | **+0.14 [-0.17, +0.47] (+0.17 / +0.12)** |
| Numa Woods | 2 | unpaced | +0.35 [-0.02, +0.82] (+0.26 / +0.44) | +0.15 [-0.08, +0.38] (+0.26 / +0.04) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) |
| Numa Woods | 2 | 30 | +0.18 [-0.09, +0.56] (+0.22 / +0.14) | +0.07 [-0.14, +0.28] (-0.08 / +0.22) | +0.01 [+0.00, +0.03] (+0.02 / +0.00) |
| Numa Woods | 3 | unpaced | +0.31 [+0.02, +0.69]* (+0.48 / +0.14) | -0.10 [-0.28, +0.09] (-0.02 / -0.18) | +0.01 [+0.00, +0.03] (+0.02 / +0.00) |
| Numa Woods | 3 | 30 | +0.20 [-0.03, +0.54] (+0.40 / +0.00) | +0.01 [-0.17, +0.19] (+0.06 / -0.04) | +0.01 [+0.00, +0.03] (+0.02 / +0.00) |
| Numa Woods | 2+3 | 30 | **+0.19 [-0.01, +0.43] (+0.31 / +0.07)** | **+0.04 [-0.10, +0.17] (-0.01 / +0.09)** | **+0.01 [+0.00, +0.03] (+0.02 / +0.00)** |
| Numa Woods | 2+3 | both | **+0.26 [+0.05, +0.51]* (+0.34 / +0.18)** | **+0.03 [-0.09, +0.15] (+0.06 / +0.01)** | **+0.01 [+0.00, +0.02] (+0.01 / +0.00)** |

"Other" causes: none in any heat.

**The orchestrator's first look holds on 100 seeds**, with these corrections:

- Logan Pass: +1.25 to +1.90 falls. Balance falls rise by 2.0 to 2.5 and knockdowns drop by 0.6 to 0.8. As said, but larger.
- Rising Wolf: shoves rise (+3.5 to +4.8) and overtakes drop (-3.5 to -5.1). **More knockdowns is not confirmed**: +0.22 [-0.07, 0.51], and the sign changes between blocks. Falls are clear only at rules 2, 30.
- Numa Woods: rules 2 overtakes -1.7 and -2.5, finish -2.9 to -3.5 s. As said.

The study's cost was +0.12 falls a rider with everyone sent. Here, per rider in the field: +0.19 Logan Pass, +0.07 Rising Wolf, +0.04 Numa Woods. The cost is mostly a Logan Pass cost.

### Where the extra falls are (falls a heat, candidate minus `entry`, four cells, from the places in the rows)

| Stretch | Logan Pass | Rising Wolf | Numa Woods |
|---|---|---|---|
| Band begins, up to the jump | **+1.84 [1.64, 2.06]*** (all balance) | +0.12 [0.02, 0.23]* | 0 |
| Jump, flight and landing before the fork | -1.01 [-1.21, -0.81]* | -0.27 [-0.45, -0.09]* | +0.07 [0.01, 0.14]* |
| On the piste beside the fork | -0.83 [-1.00, -0.67]* | -0.37 [-0.49, -0.26]* | -0.15 [-0.19, -0.11]* |
| In the shortcut | +0.70 [0.42, 1.01]* | +0.20 [-0.01, 0.43] | **+0.30 [0.10, 0.55]*** |
| First 100 m after it rejoins | **+0.91 [0.76, 1.05]*** (knockdowns) | **+0.72 [0.56, 0.88]*** (knockdowns) | +0.09 [0.03, 0.16]* |
| Later | -0.08 [-0.20, 0.04] | +0.17 [-0.15, 0.50] | -0.02 [-0.10, 0.06] |

With the band, 7.95 to 8.0 of 8 riders enter, so nearly every fall is by a rider that entered. "The others" hardly exist: 18 riders on Logan Pass and 6 on Numa Woods in 400 heats each.

### Three separate causes

I raced 22 heats to see how the falls happen: candidate and `entry`, unpaced; Logan Pass rules 2 seeds 1-5, Rising Wolf rules 3 seeds 1-3, Numa Woods rules 2 seeds 1-3. All 22 match the saved rows in falls, shortcuts and winner.

1. **A crush at the start (Logan Pass).** The band applies from 2 m, but the centre gate at 31 m comes first. Then all riders move to one side at once. They are 0.2 to 0.4 s apart from first to last. Riders are bumped again and again (69 bumps before the jump against 31), lose 0.04 to 0.3 balance each time, and fall at zero. In the rows these falls are at 34 to 66 m, 1.6 to 2.8 s into the heat, and every one has another rider named as its cause. 360 of 400 heats have at least one.
   Rising Wolf has the same gate and jump. There the field was already 1.3 to 1.5 s long at 20 m, and few fall. I did not find out why it spreads so early there.
2. **A rider stuck in the fork.** Balance drains when a rider is more than 2.2 m off a shortcut's line. A fallen rider stands up with half its balance. If it is still off the line it falls again, about every 1.3 s, until the fork ends. The first such fall is mostly just before the jump inside the fork.
   - The chance per rider that enters is the same with and without the band on Logan Pass: 3.0% and 3.2%. It is 1.8% and 2.7% on Rising Wolf. So **the band does not cause it; it sends three to six times as many riders past it.**
   - Numa Woods: 13 riders of 3,194, with 9.3 falls each on average. Without the band there were 0 of 511, where about 2 would be expected. That is too few to call a difference.
3. **Knockdowns after the rejoin.** On Logan Pass at 470 to 490 m, on Rising Wolf at 480 to 510 m. In the traced Logan Pass heats most of these riders had full balance, so by the rules they were in the air or just landing when shoved. On Rising Wolf I saw two; both had just lost 0.8 of their balance in one bump. The whole field now comes through there in one stream.

**The start crush alone explains the Logan Pass miss.** With only those extra falls taken out, the shipped mind's ratio goes from 1.31-1.44 to 0.89-0.99. On Numa Woods, taking out the extra in-fork falls gives 0.99 to 1.05. This is arithmetic on the rows, not a race: riders that did not fall there might fall later.

### Per rider that the band sends in

| Course | Riders sent | Falls a rider, with / without the band | Difference | Field's finish change per rider sent | Same, at equal falls (fit) |
|---|---|---|---|---|---|
| Logan Pass | 2,566 | 0.772 / 0.562 | +0.210 [0.143, 0.278]* | -0.38 s [-0.61, -0.16] | -0.66 s [-0.92, -0.40] |
| Rising Wolf | 2,250 | 1.547 / 1.468 | +0.079 [0.004, 0.154]* | -2.86 s [-3.31, -2.40] | -2.97 s [-3.44, -2.58] |
| Numa Woods | 2,683 | 0.368 / 0.323 | +0.045 [0.012, 0.084]* | -3.76 s [-4.03, -3.49] | -3.85 s [-4.12, -3.56] |

The rows hold no finish time per rider. The time columns divide the whole field's change by the share of riders sent, so they include effects on riders that would have entered anyway. In the traced heats sent riders gained 0.44 s (30 riders), 0.41 s (18, after 0.44 more falls each) and 3.89 s (19). That is too few to lean on.

**Is the Logan Pass shortcut a bad bet in itself? No.** Control riders that enter fall 0.44 times in the heat, those that do not 0.55. In the fork itself they fall 0.09 times each, against 0.13 for riders beside it. With the band it is 0.11 in the fork. These riders were not chosen at random, so this is a comparison and not proof. The band makes riders fall mainly before they get there.

### Why overtakes drop

- **Not shown: that a field which splits overtakes more.** In heats without the band, overtakes do not peak when about half enter. Rising Wolf: 36.2, 37.4, 35.8, 38.3, 33.6 and 38.8 per km for 0 to 5 entrants, slope -0.3 per entrant [-1.1, 0.5]. With all 8: 32.9. On Logan Pass each extra entrant goes with 1.4 fewer [-2.2, -0.6]. On Numa Woods the slope is unclear.
- **What the rows show on Rising Wolf:** 7.6 fewer overtakes a heat [-10.2, -5.1]. Of these, 6.7 are passes on snow, 1.0 at the ranges, and 1.9 involved a rider recovering from a mistake (these groups overlap). Tow time rises by 8.8 s. Finish times are spread as before. So riders follow each other more and pass less.
- **Where:** in three traced heats the gap was after the fork (39 against 50 a heat from 100 m past the rejoin). In the fork and before it the counts were about equal. That speaks against "riders cannot pass inside", but three heats are a hint and no more.
- **So the cause is not settled.** A field that is never split and arrives in one line fits, but the entrant counts do not support it.

### What a selective entrance would have to select on [inference; no arm raced this]

| Select on | What it would fix | What it would cost, from the rows |
|---|---|---|
| **A clear way** | The start crush, the largest single cost. Without it Logan Pass would be near 0.9 to 1.0 on falls | At the Logan Pass start everyone has someone beside them, so nearly everyone would be held back, and most of a small gain (0.4 s) goes. It does nothing clear for Rising Wolf overtakes |
| **Few riders** | Overtakes, if the loss grows evenly: about -0.75/km a rider on Rising Wolf, -0.3/km on Numa Woods under rules 2 | The room above 0.95 without the entrance is about 0.7 to 2.6/km on Rising Wolf: 1 to 3 more riders, not 5.6. An earlier study found 4.4 shortcuts already gave 0.893 [read, design section 6], so the loss may not grow evenly |
| **Only good forks** | Drops Logan Pass (0.4 s for +1.5 falls) | Leaves Rising Wolf and Numa Woods, which both still miss on overtakes with the whole field. It is also a rule chosen after seeing the course, which the design forbids |

- No single choice meets both marks. It would take a clear way **and** a low number.
- **By design rather than tuning:** the crush exists because every rider gets the same order at the same moment. Not moving across while another rider is level and close would remove it. The stuck rider is a race rule meeting a frozen policy: any rule that sends more riders in brings about 3 in 100 of them on Logan Pass. A hold that brings a fallen rider back to the fork's line might help. Nobody has tried it.

## 4. Hazard lanes (`hazards` minus candidate; negative falls = the lanes help)

Logan Pass and Lake McDonald: 800 of 800 heats identical.

| course | rules | pacing | falls (blocks) | tree falls | overtakes/km | shortcuts | finish, s |
|---|---|---|---|---|---|---|---|
| Rising Wolf | 2 | unpaced | -0.14 [-0.70, +0.43] (-0.10 / -0.18) | +0.09 [-0.37, +0.56] | -0.33 [-1.69, +1.05] | +0.00 [+0.00, +0.00] | -0.01 [-0.39, +0.39] |
| Rising Wolf | 2 | 30 | -0.14 [-0.71, +0.44] (-0.26 / -0.02) | -0.10 [-0.68, +0.49] | -0.79 [-2.16, +0.52] | +0.00 [+0.00, +0.00] | -0.14 [-0.49, +0.21] |
| Rising Wolf | 3 | unpaced | +0.06 [-0.53, +0.67] (+0.24 / -0.12) | +0.07 [-0.47, +0.62] | -0.08 [-1.07, +0.92] | +0.00 [+0.00, +0.00] | +0.03 [-0.27, +0.35] |
| Rising Wolf | 3 | 30 | -0.22 [-0.83, +0.38] (-0.52 / +0.08) | -0.28 [-0.86, +0.30] | +0.37 [-0.67, +1.42] | +0.00 [+0.00, +0.00] | +0.08 [-0.21, +0.36] |
| Rising Wolf | 2+3 | 30 | **-0.18 [-0.61, +0.26] (-0.39 / +0.03)** | **-0.19 [-0.62, +0.23]** | **-0.21 [-1.09, +0.65]** | **+0.00 [+0.00, +0.00]** | **-0.03 [-0.27, +0.22]** |
| Rising Wolf | 2+3 | both | **-0.11 [-0.45, +0.23] (-0.16 / -0.06)** | **-0.06 [-0.37, +0.26]** | **-0.21 [-0.86, +0.44]** | **+0.00 [+0.00, +0.00]** | **-0.01 [-0.19, +0.18]** |
| Garden Wall | 2 | unpaced | +0.12 [-0.32, +0.55] (+0.14 / +0.10) | +0.17 [-0.16, +0.49] | -0.65 [-1.55, +0.24] | +0.10 [-0.07, +0.28] | -0.16 [-0.57, +0.24] |
| Garden Wall | 2 | 30 | +0.07 [-0.42, +0.55] (-0.16 / +0.30) | +0.07 [-0.28, +0.41] | +0.22 [-0.63, +1.07] | -0.15 [-0.31, +0.01] | +0.22 [-0.22, +0.65] |
| Garden Wall | 3 | unpaced | +0.17 [-0.19, +0.53] (+0.52 / -0.18) | +0.14 [-0.13, +0.42] | -0.35 [-1.38, +0.62] | -0.10 [-0.24, +0.03] | +0.37 [+0.02, +0.75]* |
| Garden Wall | 3 | 30 | +0.02 [-0.35, +0.41] (+0.10 / -0.06) | -0.02 [-0.31, +0.28] | -0.70 [-1.62, +0.17] | +0.10 [-0.03, +0.23] | -0.00 [-0.38, +0.39] |
| Garden Wall | 2+3 | 30 | **+0.04 [-0.30, +0.40] (-0.03 / +0.12)** | **+0.03 [-0.23, +0.27]** | **-0.24 [-0.97, +0.46]** | **-0.03 [-0.12, +0.07]** | **+0.11 [-0.21, +0.43]** |
| Garden Wall | 2+3 | both | **+0.10 [-0.15, +0.34] (+0.15 / +0.04)** | **+0.09 [-0.07, +0.24]** | **-0.37 [-1.01, +0.22]** | **-0.01 [-0.10, +0.07]** | **+0.10 [-0.12, +0.33]** |
| Numa Woods | 2 | unpaced | +0.22 [-0.39, +0.88] (+0.00 / +0.44) | -0.01 [-0.03, +0.00] | +0.01 [-0.68, +0.67] | +0.00 [-0.03, +0.03] | +0.07 [-0.18, +0.33] |
| Numa Woods | 2 | 30 | +0.31 [-0.18, +0.85] (-0.06 / +0.68) | +0.01 [-0.02, +0.04] | +0.56 [-0.23, +1.38] | -0.01 [-0.03, +0.00] | -0.05 [-0.28, +0.19] |
| Numa Woods | 3 | unpaced | +0.20 [-0.26, +0.69] (+0.36 / +0.04) | -0.02 [-0.05, +0.00] | +0.01 [-0.53, +0.56] | +0.00 [-0.03, +0.03] | -0.03 [-0.21, +0.15] |
| Numa Woods | 3 | 30 | +0.17 [-0.10, +0.51] (+0.40 / -0.06) | +0.01 [-0.02, +0.05] | -0.17 [-0.69, +0.35] | +0.01 [+0.00, +0.03] | +0.07 [-0.07, +0.21] |
| Numa Woods | 2+3 | 30 | **+0.24 [-0.05, +0.55] (+0.17 / +0.31)** | **+0.01 [-0.01, +0.04]** | **+0.19 [-0.28, +0.67]** | **+0.00 [-0.01, +0.01]** | **+0.01 [-0.13, +0.15]** |
| Numa Woods | 2+3 | both | **+0.23 [-0.04, +0.51] (+0.17 / +0.28)** | **-0.00 [-0.02, +0.02]** | **+0.10 [-0.23, +0.44]** | **+0.00 [-0.01, +0.01]** | **+0.02 [-0.10, +0.13]** |

Nothing measurable. 1 of 56 intervals is clear (finish on Garden Wall, slower with lanes), and not in both blocks. Chance would give about 3.

## 5. Payoffs inside the candidate (candidate minus `payoffs` column; negative falls = payoffs help)

| course | rules | pacing | falls (blocks) | tree falls | overtakes/km | shortcuts | finish, s |
|---|---|---|---|---|---|---|---|
| Logan Pass | 2+3 | 30 | **+0.00 [-0.17, +0.16] (-0.04 / +0.04)** | **+0.00 [+0.00, +0.00]** | **-0.27 [-0.65, +0.10]** | **+0.00 [+0.00, +0.00]** | **-0.01 [-0.11, +0.09]** |
| Logan Pass | 2+3 | both | **+0.04 [-0.07, +0.16] (-0.04 / +0.12)** | **+0.00 [+0.00, +0.00]** | **-0.19 [-0.44, +0.05]** | **+0.00 [+0.00, +0.00]** | **+0.00 [-0.07, +0.07]** |
| Rising Wolf | 2+3 | 30 | **-0.04 [-0.47, +0.40] (-0.24 / +0.17)** | **+0.03 [-0.38, +0.45]** | **-0.74 [-1.62, +0.15]** | **+0.00 [+0.00, +0.00]** | **-0.01 [-0.25, +0.23]** |
| Rising Wolf | 2+3 | both | **-0.07 [-0.49, +0.34] (-0.30 / +0.15)** | **-0.03 [-0.42, +0.35]** | **-0.85 [-1.65, -0.06]*** | **+0.00 [+0.00, +0.00]** | **-0.02 [-0.22, +0.18]** |
| Lake McDonald | 2+3 | 30 | **+0.03 [-0.29, +0.36] (-0.05 / +0.11)** | **+0.00 [+0.00, +0.00]** | **-0.24 [-0.61, +0.13]** | **+0.01 [+0.00, +0.03]** | **-0.03 [-0.16, +0.09]** |
| Lake McDonald | 2+3 | both | **-0.11 [-0.36, +0.12] (-0.06 / -0.15)** | **+0.00 [+0.00, +0.00]** | **-0.42 [-0.73, -0.12]*** | **+0.01 [+0.00, +0.03]** | **-0.08 [-0.19, +0.03]** |
| Garden Wall | 2+3 | 30 | **-0.06 [-0.38, +0.28] (+0.11 / -0.22)** | **+0.03 [-0.20, +0.26]** | **-0.41 [-1.15, +0.33]** | **+0.01 [-0.09, +0.12]** | **-0.18 [-0.47, +0.11]** |
| Garden Wall | 2+3 | both | **-0.07 [-0.33, +0.20] (-0.10 / -0.04)** | **+0.01 [-0.18, +0.21]** | **-0.39 [-1.07, +0.29]** | **+0.01 [-0.09, +0.10]** | **-0.12 [-0.36, +0.12]** |
| Numa Woods | 2+3 | 30 | **-0.21 [-0.53, +0.05] (-0.25 / -0.17)** | **-0.01 [-0.04, +0.01]** | **-0.32 [-0.64, -0.01]*** | **+0.01 [+0.00, +0.01]** | **-0.04 [-0.14, +0.06]** |
| Numa Woods | 2+3 | both | **-0.15 [-0.47, +0.12] (-0.20 / -0.10)** | **-0.01 [-0.04, +0.01]** | **-0.41 [-0.72, -0.11]*** | **+0.00 [-0.01, +0.02]** | **-0.01 [-0.10, +0.08]** |

No benefit. 4 of 84 single-cell intervals are clear, as chance would give. One holds in both blocks: 0.74 fewer overtakes/km on Lake McDonald, rules 3 unpaced. Pooled, overtakes are lower with payoffs on three courses. That supports leaving them off.

## 6. The redesign against today's mind (negative falls = the redesign is better)

`payoffs` column minus `present`:

| course | rules | pacing | falls (blocks) | tree falls | overtakes/km | shortcuts | finish, s |
|---|---|---|---|---|---|---|---|
| Logan Pass | 2+3 | 30 | **+1.31 [+0.81, +1.82]* (+1.34 / +1.28)** | **+0.00 [+0.00, +0.00]** | **+0.28 [-0.97, +1.52]** | **+6.41 [+6.23, +6.59]*** | **+0.32 [+0.13, +0.51]*** |
| Logan Pass | 2+3 | both | **+1.61 [+1.14, +2.09]* (+1.53 / +1.70)** | **+0.00 [+0.00, +0.00]** | **+0.66 [-0.32, +1.66]** | **+6.41 [+6.24, +6.58]*** | **+0.42 [+0.25, +0.58]*** |
| Rising Wolf | 2+3 | 30 | **+1.95 [+1.43, +2.48]* (+1.89 / +2.00)** | **+1.55 [+1.12, +1.99]*** | **-2.59 [-4.37, -0.82]*** | **+6.64 [+6.42, +6.86]*** | **-1.80 [-2.18, -1.42]*** |
| Rising Wolf | 2+3 | both | **+1.98 [+1.52, +2.45]* (+1.97 / +1.98)** | **+1.63 [+1.26, +2.00]*** | **-2.53 [-4.20, -0.89]*** | **+6.66 [+6.45, +6.87]*** | **-1.76 [-2.13, -1.39]*** |
| Lake McDonald | 2+3 | 30 | **-0.14 [-0.49, +0.21] (-0.17 / -0.10)** | **+0.00 [+0.00, +0.00]** | **-0.24 [-0.69, +0.21]** | **-0.01 [-0.03, +0.00]** | **+0.18 [+0.04, +0.33]*** |
| Lake McDonald | 2+3 | both | **-0.08 [-0.34, +0.19] (-0.14 / -0.02)** | **+0.00 [+0.00, +0.00]** | **-0.18 [-0.58, +0.22]** | **-0.01 [-0.03, +0.01]** | **+0.13 [+0.01, +0.25]*** |
| Garden Wall | 2+3 | 30 | **-0.72 [-1.10, -0.35]* (-0.90 / -0.55)** | **-0.83 [-1.15, -0.52]*** | **+1.82 [+0.85, +2.83]*** | **+4.12 [+3.94, +4.30]*** | **-1.70 [-2.03, -1.36]*** |
| Garden Wall | 2+3 | both | **-0.80 [-1.12, -0.48]* (-0.85 / -0.74)** | **-0.91 [-1.15, -0.66]*** | **+1.74 [+0.88, +2.59]*** | **+4.11 [+3.96, +4.27]*** | **-1.75 [-2.07, -1.44]*** |
| Numa Woods | 2+3 | 30 | **+0.35 [+0.04, +0.69]* (+0.50 / +0.20)** | **+0.02 [+0.00, +0.04]** | **-1.42 [-2.12, -0.70]*** | **+6.88 [+6.74, +7.03]*** | **-3.04 [-3.33, -2.76]*** |
| Numa Woods | 2+3 | both | **+0.31 [+0.01, +0.65]* (+0.40 / +0.22)** | **+0.01 [-0.01, +0.04]** | **-1.41 [-2.05, -0.74]*** | **+6.91 [+6.79, +7.03]*** | **-3.03 [-3.29, -2.77]*** |

Candidate minus `present`:

| course | rules | pacing | falls (blocks) | tree falls | overtakes/km | shortcuts | finish, s |
|---|---|---|---|---|---|---|---|
| Logan Pass | 2+3 | 30 | **+1.31 [+0.84, +1.80]* (+1.30 / +1.32)** | **+0.00 [+0.00, +0.00]** | **+0.01 [-1.22, +1.25]** | **+6.41 [+6.23, +6.59]*** | **+0.32 [+0.11, +0.52]*** |
| Logan Pass | 2+3 | both | **+1.66 [+1.19, +2.12]* (+1.49 / +1.82)** | **+0.00 [+0.00, +0.00]** | **+0.47 [-0.53, +1.47]** | **+6.41 [+6.24, +6.58]*** | **+0.42 [+0.25, +0.59]*** |
| Rising Wolf | 2+3 | 30 | **+1.91 [+1.34, +2.48]* (+1.65 / +2.17)** | **+1.58 [+1.17, +2.00]*** | **-3.33 [-5.05, -1.68]*** | **+6.64 [+6.42, +6.86]*** | **-1.81 [-2.20, -1.42]*** |
| Rising Wolf | 2+3 | both | **+1.90 [+1.41, +2.42]* (+1.67 / +2.13)** | **+1.60 [+1.27, +1.94]*** | **-3.37 [-4.94, -1.89]*** | **+6.66 [+6.45, +6.87]*** | **-1.77 [-2.14, -1.40]*** |
| Lake McDonald | 2+3 | 30 | **-0.10 [-0.29, +0.08] (-0.22 / +0.01)** | **+0.00 [+0.00, +0.00]** | **-0.47 [-0.86, -0.07]*** | **+0.00 [+0.00, +0.00]** | **+0.15 [+0.03, +0.28]*** |
| Lake McDonald | 2+3 | both | **-0.19 [-0.33, -0.05]* (-0.20 / -0.17)** | **+0.00 [+0.00, +0.00]** | **-0.60 [-0.90, -0.30]*** | **+0.01 [+0.00, +0.01]** | **+0.05 [-0.04, +0.14]** |
| Garden Wall | 2+3 | 30 | **-0.78 [-1.16, -0.40]* (-0.79 / -0.77)** | **-0.80 [-1.10, -0.50]*** | **+1.41 [+0.47, +2.38]*** | **+4.13 [+3.95, +4.32]*** | **-1.88 [-2.23, -1.52]*** |
| Garden Wall | 2+3 | both | **-0.87 [-1.16, -0.57]* (-0.95 / -0.78)** | **-0.90 [-1.11, -0.68]*** | **+1.35 [+0.62, +2.10]*** | **+4.12 [+3.96, +4.28]*** | **-1.87 [-2.17, -1.59]*** |
| Numa Woods | 2+3 | 30 | **+0.14 [-0.11, +0.42] (+0.25 / +0.03)** | **+0.01 [+0.00, +0.03]** | **-1.74 [-2.42, -1.03]*** | **+6.89 [+6.75, +7.03]*** | **-3.08 [-3.37, -2.81]*** |
| Numa Woods | 2+3 | both | **+0.16 [-0.08, +0.43] (+0.20 / +0.12)** | **+0.00 [-0.02, +0.02]** | **-1.82 [-2.47, -1.17]*** | **+6.92 [+6.80, +7.03]*** | **-3.04 [-3.29, -2.79]*** |

- **Gives:** Garden Wall (0.8 fewer falls, +1.7 overtakes/km, 1.8 s faster), and time on Rising Wolf (1.8 s) and Numa Woods (3.0 s).
- **Loses:** Rising Wolf falls (+2.0, of which 1.6 at trees) and overtakes (-2.5/km); Logan Pass falls (+1.6) and 0.4 s; Numa Woods overtakes (-1.4/km).
- Logan Pass gets slower although 6.4 more riders take the shortcut. The falls eat the gain, and today's mind already beats the control there by 0.6 to 0.95 s.
- On Rising Wolf the redesign is about 2 falls a heat worse, even after trunk rows save about 1 and with the entrance costing about 0.6.

## 7. Garden Wall

Shipped mind (`payoffs`) minus control:

| course | rules | pacing | falls (blocks) | tree falls | overtakes/km | shortcuts | finish, s |
|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | +0.22 [-0.03, +0.48] (+0.48 / -0.04) | +0.16 [-0.06, +0.38] | +0.06 [-0.53, +0.64] | +0.00 [-0.09, +0.09] | +0.00 [-0.28, +0.28] |
| Garden Wall | 2 | 30 | +0.14 [-0.09, +0.36] (+0.20 / +0.08) | +0.11 [-0.07, +0.29] | +0.34 [-0.24, +0.98] | -0.03 [-0.12, +0.07] | -0.10 [-0.33, +0.13] |
| Garden Wall | 3 | unpaced | -0.26 [-0.55, +0.00] (-0.30 / -0.22) | -0.20 [-0.41, -0.01]* | +0.15 [-0.28, +0.58] | +0.00 [-0.09, +0.09] | -0.20 [-0.43, +0.03] |
| Garden Wall | 3 | 30 | -0.14 [-0.43, +0.12] (-0.24 / -0.04) | -0.09 [-0.29, +0.10] | +0.29 [-0.13, +0.77] | -0.01 [-0.07, +0.04] | -0.12 [-0.30, +0.06] |
| Garden Wall | 2+3 | 30 | **+0.00 [-0.17, +0.17] (-0.02 / +0.02)** | **+0.01 [-0.13, +0.14]** | **+0.32 [-0.11, +0.83]** | **-0.02 [-0.07, +0.03]** | **-0.11 [-0.25, +0.03]** |
| Garden Wall | 2+3 | both | **-0.01 [-0.18, +0.14] (+0.04 / -0.06)** | **-0.01 [-0.14, +0.12]** | **+0.21 [-0.16, +0.58]** | **-0.01 [-0.06, +0.04]** | **-0.10 [-0.25, +0.03]** |

Candidate minus control:

| course | rules | pacing | falls (blocks) | tree falls | overtakes/km | shortcuts | finish, s |
|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | +0.00 [-0.37, +0.36] (-0.06 / +0.06) | -0.03 [-0.36, +0.29] | -0.13 [-1.09, +0.81] | -0.11 [-0.31, +0.09] | +0.00 [-0.44, +0.44] |
| Garden Wall | 2 | 30 | +0.12 [-0.34, +0.58] (+0.42 / -0.18) | +0.15 [-0.20, +0.50] | -0.06 [-1.05, +0.97] | -0.05 [-0.20, +0.11] | -0.24 [-0.70, +0.20] |
| Garden Wall | 3 | unpaced | -0.21 [-0.69, +0.24] (-0.38 / -0.04) | -0.02 [-0.35, +0.29] | -0.39 [-1.44, +0.64] | +0.10 [-0.03, +0.23] | -0.34 [-0.70, +0.03] |
| Garden Wall | 3 | 30 | -0.23 [-0.66, +0.20] (-0.24 / -0.22) | -0.07 [-0.36, +0.22] | -0.14 [-1.01, +0.73] | +0.04 [-0.10, +0.18] | -0.33 [-0.66, +0.00] |
| Garden Wall | 2+3 | 30 | **-0.06 [-0.41, +0.29] (+0.09 / -0.20)** | **+0.04 [-0.19, +0.27]** | **-0.10 [-0.89, +0.71]** | **-0.01 [-0.10, +0.10]** | **-0.29 [-0.59, +0.01]** |
| Garden Wall | 2+3 | both | **-0.08 [-0.38, +0.21] (-0.07 / -0.10)** | **+0.01 [-0.21, +0.21]** | **-0.18 [-0.91, +0.56]** | **-0.01 [-0.11, +0.10]** | **-0.23 [-0.49, +0.04]** |

Today's mind minus control:

| course | rules | pacing | falls (blocks) | tree falls | overtakes/km | shortcuts | finish, s |
|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | +0.93 [+0.45, +1.40]* (+1.12 / +0.74) | +0.93 [+0.53, +1.32]* | -1.59 [-2.78, -0.37]* | -4.20 [-4.39, -4.01]* | +1.71 [+1.17, +2.23]* |
| Garden Wall | 2 | 30 | +0.77 [+0.29, +1.25]* (+0.80 / +0.74) | +0.85 [+0.45, +1.27]* | -1.47 [-2.64, -0.32]* | -4.27 [-4.50, -4.03]* | +1.42 [+0.96, +1.86]* |
| Garden Wall | 3 | unpaced | +0.77 [+0.23, +1.33]* (+0.68 / +0.86) | +1.01 [+0.61, +1.42]* | -1.51 [-2.55, -0.50]* | -4.01 [-4.23, -3.80]* | +1.70 [+1.25, +2.15]* |
| Garden Wall | 3 | 30 | +0.68 [+0.17, +1.18]* (+0.96 / +0.40) | +0.83 [+0.42, +1.23]* | -1.54 [-2.66, -0.45]* | -4.01 [-4.21, -3.80]* | +1.77 [+1.35, +2.19]* |
| Garden Wall | 2+3 | 30 | **+0.72 [+0.33, +1.11]* (+0.88 / +0.57)** | **+0.84 [+0.53, +1.15]*** | **-1.50 [-2.50, -0.55]*** | **-4.14 [-4.32, -3.96]*** | **+1.59 [+1.25, +1.93]*** |
| Garden Wall | 2+3 | both | **+0.79 [+0.44, +1.14]* (+0.89 / +0.69)** | **+0.91 [+0.65, +1.16]*** | **-1.53 [-2.40, -0.67]*** | **-4.12 [-4.28, -3.96]*** | **+1.65 [+1.33, +1.97]*** |

The fault is gone. Today's mind takes 4.1 fewer shortcuts than the control, is 1.65 s slower and hits 0.9 more trees. The shipped mind and the candidate match the control on shortcuts and tree falls, and are 0.1 and 0.2 s faster (not clear). The brief's 2.4 s for today's mind came from an earlier study; here it is 1.4 to 1.8 s.

## 8. Harness checks

- `present` equals the `mind` column of `exp-arms-1` in **1,200 of 1,200** heats (three shared courses, both rule sets and pacings, 13 outcome and turn fields). The control is equal in 1,200 of 1,200.
- No rider is unfinished. No turn is late, skipped, missed or in error, no record failed, and no observation was dropped, in any column.
- Every arm changes heats only where it should (sections 2 to 4).
- 22 of 22 heats raced here repeat the saved rows.
- The rows' own repeat count (4.53) is a little above mine from fall events (4.29), because it also counts earlier strikes without a fall. My matching puts a fall at the nearest trunk. About 7% of Rising Wolf tree falls were more than 3 m away, mostly riders hit in the air.

## 9. The design's decision rules, as amended

| Rule | Decision | Figures |
|---|---|---|
| **R0** Garden Wall | **Does not trip.** | Falls of the shipped mind: 1.061 [0.992, 1.136] (blocks 1.133 / 0.989), 1.039, 0.924, 0.959. As first written (every point estimate) the first cell would have tripped it. At a true 1.061 it would pass 400 seeds 29 times in 100, so it stays a risk |
| **R1** trunks ship? | **Fails at `saw` with `falls`.** 0.82 does not reach 1.0. | Rising Wolf at 30, pooled: -0.82 [-1.12, -0.52], blocks -0.91 / -0.74. Clear, same sign, too small. The limits hold: overtakes 1.003 of the arm, Garden Wall -0.07 [-0.17, 0.01]. The rule's next step is `strikes`, then `marks` |
| **R2** level | Not raced | Only `saw` was raced. The estimate in section 2 says `marks` could clear its 0.7 bar |
| **R3** strikes without a fall | Not raced | At most 0.24 repeats a heat had only such strikes before them, so it can hardly close the gap to 1.0 alone |
| **R4** entrance | **Off by default (outcome 2).** | See below |
| **R5** hazard lanes | **Off.** Garden Wall does not reopen it | Pooled over both pacings: Rising Wolf -0.11 [-0.45, 0.23], Garden Wall +0.10 [-0.15, 0.34]. The rule asks for -0.7, clear |
| **R6** feelings, recover | Not tested here | No arm switches them |

**R4 in detail.** "Without the entrance" is `payoffs` minus (`mind` minus `entry`), cell by cell (N5).

| rules | pacing | course | falls: shipped | falls: without [95%] | blocks | P400 | overtakes: shipped | overtakes: without [95%] | P400 |
|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | Logan Pass | 1.434 | 1.035 [0.966, 1.107] | 1.057 / 1.014 | 0.80 | 0.993 | 0.981 [0.945, 1.016] | 1.00 |
| 2 | 30 | Logan Pass | 1.308 | 1.014 [0.944, 1.089] | 1.033 / 0.995 | 0.97 | 0.977 | 0.984 [0.950, 1.018] | 1.00 |
| 3 | unpaced | Logan Pass | 1.436 | 0.983 [0.917, 1.050] | 0.972 / 0.995 | 1.00 | 1.034 | 1.001 [0.971, 1.032] | 1.00 |
| 3 | 30 | Logan Pass | 1.333 | 1.029 [0.959, 1.102] | 0.995 / 1.064 | 0.87 | 0.980 | 1.006 [0.973, 1.040] | 1.00 |
| 2 | unpaced | Rising Wolf | 0.969 | 0.921 [0.852, 0.994] | 0.929 / 0.912 | 1.00 | 0.909 | 1.019 [0.950, 1.089] | 1.00 |
| 2 | 30 | Rising Wolf | 0.974 | 0.875 [0.807, 0.946] | 0.851 / 0.901 | 1.00 | 0.906 | 1.001 [0.941, 1.064] | 1.00 |
| 3 | unpaced | Rising Wolf | 0.947 | 0.937 [0.879, 0.997] | 0.920 / 0.953 | 1.00 | 0.860 | 0.970 [0.928, 1.014] | 0.97 |
| 3 | 30 | Rising Wolf | 0.957 | 0.938 [0.876, 1.002] | 0.961 / 0.917 | 1.00 | 0.861 | 0.995 [0.949, 1.043] | 1.00 |
| 2 | unpaced | Numa Woods | 1.141 | 0.960 [0.736, 1.207] | 1.031 / 0.897 | 0.93 | 0.908 | 0.967 [0.939, 0.997] | 0.99 |
| 2 | 30 | Numa Woods | 1.134 | 1.040 [0.871, 1.232] | 1.146 / 0.945 | 0.58 | 0.911 | 0.998 [0.971, 1.024] | 1.00 |
| 3 | unpaced | Numa Woods | 1.154 | 1.067 [0.958, 1.181] | 0.992 / 1.135 | 0.28 | 0.964 | 0.999 [0.974, 1.025] | 1.00 |
| 3 | 30 | Numa Woods | 1.150 | 1.063 [0.977, 1.164] | 1.025 / 1.098 | 0.30 | 0.969 | 0.993 [0.972, 1.014] | 1.00 |

- All twelve cells miss with the entrance. Ten pass both marks without it.
- The two Numa Woods cells under rules 3 stay over the line as a point estimate (1.067, 1.063). Read by point estimates alone they would be outcome 3, "look for another cause". Read as amended they show no miss. The directly raced arm `entry`, which has less noise but acts on payoffs, is at 0.992 and 0.976. I read them as outcome 2.
- **Trunks without the entrance should not be registered on this evidence alone.** For that calculated mind, all 20 cells pass both marks at 400 seeds in about 2% of draws. The weak ones are Garden Wall rules 2 unpaced (0.29), Numa Woods rules 3 (0.28, 0.30) and rules 2 at 30 (0.58). The raced arm `entry` gives 7%. Both are rough: one noisy 100-seed estimate is taken as the truth in 40 checks at once. It needs a run of the real mind with payoffs and entrance off.

## Not verified

- **The mind without entrance and without payoffs was not raced.** It is calculated from three columns.
- **What was known before.** The orchestrator had seen seeds 1 to 50 before writing question 9 (Logan Pass falls 1.30 to 1.37; trunk savings 0.7 to 1.5). The rules and their amendments were written before any result. Nothing was tuned on it. For R1 and R4, seeds 51 to 100 agree with 1 to 50 by themselves.
- Seeds 1 to 100 also served to design the features. Effects may be flattered.
- The rows come from a JavaScript stand-in that costs no engine time. A graph version will be slower to act, so 30 here is an upper bound.
- Why overtakes drop on Rising Wolf. Why the Rising Wolf field spreads out so early. Whether a stuck rider can be helped.
- The avoidable repeats, and all of the selective entrance, are estimates or inference.
- The crush and the rejoin shoves were seen in 11 candidate heats. Their places, times and causes were checked on all rows; bumps and balance are not in the rows.
- Levels `strikes`, `marks` and `heard`, a true 60 pacing, held-out seeds, and the browser.
- P400 and the joint chances treat 100-seed ratios as true.

## Commands

All in `<scratch>/p1b/an-holds-work/`, each `python3 -I <file>`: `main.py` (sections 1, 2, 4 to 8), `extra.py` (R rules, counts, P400 together), `deep.py` (zones, riders sent, entrants), `trunk.py` and `trunk2.py` (repeat strikes), `pos.py` (places, time per rider sent, overtakes), `serial.py` (stuck riders, arithmetic), `tr.py` (traced heats), `tabs.py` and `mk.py` (this file's tables). `node geo.mjs geo.json` writes the course places.
Heats raced: `flock <worktrees>/.cpu.lock ./runtrace.sh`, four commands of 4 to 6 heats, one at a time, 22 in all, seeds 1 to 5. No worktree was changed.
