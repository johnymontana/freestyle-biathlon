# Analysis M: how precisely can 100 seeds judge the 5% marks?

## Outcome

- **With 100 seeds the all-cells mark is decided mostly by luck for a mind that is level with the control.** Such a mind passes all 36 checks (18 cells, two marks) 29% of the time on three courses [run] and about 11% on five [estimate, stand-in courses].
- **Falls are the bottleneck.** A level mind passes the 18 falls cells 33% of the time and the 18 overtakes cells 87% [run].
- **A wrong pass is rare.** A mind exactly at a mark passes that mark about 0.1% of the time at any number of seeds, because it needs up to 18 coin flips to land right [run]. A mind 10% worse on one course, in all its cells, is failed over 99.9% of the time at 100 seeds [run].
- **About 400 seeds fix it for a level mind** on three courses, about 420 to 450 on five [run; five is an estimate]. More seeds do not help a mind whose true value is at the mark.
- **The present mind:** no course and rule set is shown to be beyond either mark. Falls are clearly lower on Rising Wolf. Lake McDonald under rules 2 is probably a little up, best estimate +3.9%, but neither "up at all" nor "past 5%" is established.

## Method

Labels: **[run]** computed here from the saved rows; **[read]** from another report; **[estimate]** rests on a stand-in or judgement. Every number in the tables is [run] unless the heading says otherwise. No heat was simulated.

- Data: `p1/artifacts/`, control and full-mind rows, seeds 1-100 and 931001-931100, build 7329e1d, learning off [read]. The spent held-out seeds were read, not raced again.
- Control rows are identical across pacings [run]. Seed order and course order were asserted.
- Ratio = mean of the mind over seeds / mean of the control over seeds. Bootstrap: 10,000 resamples of seeds, keeping each pair together.
- Luck simulation: 200 seeds (both blocks). Each cell's mind values are multiplied so its ratio is exactly R. Then n seeds are drawn with replacement, the same seeds for all courses, rules and pacings, 20,000 times. A cell passes on its point estimate. Simulation error is at most 0.4 points (0.7 for figures from `extra.py`, which used 5,000 draws).
- Five courses: the two extra courses copy Rising Wolf's rows and draw their own seeds. **This is a stand-in, not data.** Using Logan Pass or Lake McDonald instead gives 14% and 12% in place of 11% for a level mind at 100 seeds.
- Adding a constant instead of multiplying gives 32% in place of 29% at 100 seeds, and 96% at 400. The conclusion does not depend on that choice.

## 1. Every cell: ratio, standard error, interval

The delta method and the bootstrap agree: standard errors within 1.7% of each other, interval ends within 0.017, and no verdict about spanning the mark changes. All six point misses span the mark.

#### held-out, falls

| rules | pacing | course | control | mind | ratio | SE delta | SE boot | 95% delta | 95% boot | point estimate | interval spans mark |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | logan-pass | 4.41 | 4.44 | 1.0068 | 0.0348 | 0.0346 | 0.938-1.076 | 0.941-1.078 | pass | yes |
| 2 | unpaced | rising-wolf | 12.69 | 10.65 | 0.8392 | 0.0283 | 0.0282 | 0.783-0.895 | 0.786-0.896 | pass | no |
| 2 | unpaced | lake-mcdonald | 4.89 | 5.12 | 1.0470 | 0.0415 | 0.0420 | 0.965-1.129 | 0.969-1.132 | pass | yes |
| 2 | 60 | logan-pass | 4.41 | 4.33 | 0.9819 | 0.0352 | 0.0351 | 0.912-1.052 | 0.916-1.053 | pass | yes |
| 2 | 60 | rising-wolf | 12.69 | 10.76 | 0.8479 | 0.0298 | 0.0298 | 0.789-0.907 | 0.792-0.909 | pass | no |
| 2 | 60 | lake-mcdonald | 4.89 | 5.19 | 1.0613 | 0.0412 | 0.0416 | 0.980-1.143 | 0.985-1.149 | MISS | yes |
| 2 | 30 | logan-pass | 4.41 | 4.51 | 1.0227 | 0.0350 | 0.0349 | 0.953-1.092 | 0.956-1.094 | pass | yes |
| 2 | 30 | rising-wolf | 12.69 | 11.27 | 0.8881 | 0.0301 | 0.0304 | 0.828-0.948 | 0.831-0.949 | pass | no |
| 2 | 30 | lake-mcdonald | 4.89 | 4.97 | 1.0164 | 0.0361 | 0.0360 | 0.945-1.088 | 0.945-1.086 | pass | yes |
| 3 | unpaced | logan-pass | 4.23 | 4.37 | 1.0331 | 0.0328 | 0.0326 | 0.968-1.098 | 0.972-1.099 | pass | yes |
| 3 | unpaced | rising-wolf | 12.31 | 9.58 | 0.7782 | 0.0263 | 0.0263 | 0.726-0.830 | 0.728-0.830 | pass | no |
| 3 | unpaced | lake-mcdonald | 4.79 | 4.80 | 1.0021 | 0.0366 | 0.0368 | 0.930-1.075 | 0.933-1.078 | pass | yes |
| 3 | 60 | logan-pass | 4.23 | 4.28 | 1.0118 | 0.0421 | 0.0422 | 0.928-1.095 | 0.934-1.099 | pass | yes |
| 3 | 60 | rising-wolf | 12.31 | 9.76 | 0.7929 | 0.0260 | 0.0260 | 0.741-0.844 | 0.743-0.846 | pass | no |
| 3 | 60 | lake-mcdonald | 4.79 | 4.55 | 0.9499 | 0.0429 | 0.0431 | 0.865-1.035 | 0.865-1.034 | pass | no |
| 3 | 30 | logan-pass | 4.23 | 4.52 | 1.0686 | 0.0385 | 0.0390 | 0.992-1.145 | 0.996-1.149 | MISS | yes |
| 3 | 30 | rising-wolf | 12.31 | 9.88 | 0.8026 | 0.0272 | 0.0274 | 0.749-0.857 | 0.750-0.858 | pass | no |
| 3 | 30 | lake-mcdonald | 4.79 | 4.56 | 0.9520 | 0.0359 | 0.0359 | 0.881-1.023 | 0.879-1.020 | pass | no |

#### held-out, ot

| rules | pacing | course | control | mind | ratio | SE delta | SE boot | 95% delta | 95% boot | point estimate | interval spans mark |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | logan-pass | 24.72 | 24.69 | 0.9988 | 0.0160 | 0.0159 | 0.967-1.031 | 0.968-1.030 | pass | no |
| 2 | unpaced | rising-wolf | 36.03 | 34.48 | 0.9571 | 0.0270 | 0.0267 | 0.904-1.011 | 0.906-1.011 | pass | yes |
| 2 | unpaced | lake-mcdonald | 22.12 | 21.91 | 0.9902 | 0.0135 | 0.0134 | 0.963-1.017 | 0.964-1.017 | pass | no |
| 2 | 60 | logan-pass | 24.72 | 23.93 | 0.9678 | 0.0152 | 0.0151 | 0.938-0.998 | 0.938-0.998 | pass | yes |
| 2 | 60 | rising-wolf | 36.03 | 35.80 | 0.9937 | 0.0282 | 0.0279 | 0.938-1.050 | 0.940-1.049 | pass | yes |
| 2 | 60 | lake-mcdonald | 22.12 | 21.75 | 0.9830 | 0.0146 | 0.0144 | 0.954-1.012 | 0.955-1.011 | pass | no |
| 2 | 30 | logan-pass | 24.72 | 24.16 | 0.9771 | 0.0120 | 0.0120 | 0.953-1.001 | 0.954-1.001 | pass | no |
| 2 | 30 | rising-wolf | 36.03 | 35.52 | 0.9858 | 0.0283 | 0.0282 | 0.930-1.042 | 0.933-1.042 | pass | yes |
| 2 | 30 | lake-mcdonald | 22.12 | 21.91 | 0.9903 | 0.0126 | 0.0124 | 0.965-1.015 | 0.966-1.015 | pass | no |
| 3 | unpaced | logan-pass | 27.52 | 26.98 | 0.9804 | 0.0163 | 0.0161 | 0.948-1.013 | 0.949-1.013 | pass | yes |
| 3 | unpaced | rising-wolf | 36.35 | 35.84 | 0.9859 | 0.0259 | 0.0258 | 0.935-1.037 | 0.937-1.040 | pass | yes |
| 3 | unpaced | lake-mcdonald | 22.15 | 22.00 | 0.9932 | 0.0118 | 0.0119 | 0.970-1.017 | 0.970-1.017 | pass | no |
| 3 | 60 | logan-pass | 27.52 | 26.26 | 0.9544 | 0.0169 | 0.0167 | 0.921-0.988 | 0.922-0.988 | pass | yes |
| 3 | 60 | rising-wolf | 36.35 | 36.88 | 1.0145 | 0.0240 | 0.0241 | 0.967-1.062 | 0.970-1.063 | pass | no |
| 3 | 60 | lake-mcdonald | 22.15 | 22.31 | 1.0074 | 0.0124 | 0.0124 | 0.983-1.032 | 0.983-1.032 | pass | no |
| 3 | 30 | logan-pass | 27.52 | 26.95 | 0.9795 | 0.0145 | 0.0143 | 0.951-1.008 | 0.952-1.008 | pass | no |
| 3 | 30 | rising-wolf | 36.35 | 37.33 | 1.0269 | 0.0232 | 0.0232 | 0.981-1.073 | 0.984-1.073 | pass | no |
| 3 | 30 | lake-mcdonald | 22.15 | 22.24 | 1.0040 | 0.0117 | 0.0117 | 0.981-1.027 | 0.981-1.026 | pass | no |

#### tuning, falls

| rules | pacing | course | control | mind | ratio | SE delta | SE boot | 95% delta | 95% boot | point estimate | interval spans mark |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | logan-pass | 4.26 | 4.11 | 0.9648 | 0.0360 | 0.0355 | 0.893-1.036 | 0.897-1.037 | pass | no |
| 2 | unpaced | rising-wolf | 13.00 | 10.32 | 0.7938 | 0.0275 | 0.0271 | 0.739-0.848 | 0.743-0.850 | pass | no |
| 2 | unpaced | lake-mcdonald | 4.58 | 4.79 | 1.0459 | 0.0366 | 0.0365 | 0.973-1.118 | 0.977-1.120 | pass | yes |
| 2 | 60 | logan-pass | 4.26 | 4.11 | 0.9648 | 0.0308 | 0.0307 | 0.904-1.026 | 0.906-1.027 | pass | no |
| 2 | 60 | rising-wolf | 13.00 | 10.64 | 0.8185 | 0.0273 | 0.0272 | 0.764-0.873 | 0.766-0.874 | pass | no |
| 2 | 60 | lake-mcdonald | 4.58 | 4.81 | 1.0502 | 0.0371 | 0.0372 | 0.977-1.124 | 0.979-1.126 | MISS | yes |
| 2 | 30 | logan-pass | 4.26 | 4.28 | 1.0047 | 0.0317 | 0.0318 | 0.942-1.068 | 0.943-1.070 | pass | yes |
| 2 | 30 | rising-wolf | 13.00 | 10.79 | 0.8300 | 0.0271 | 0.0268 | 0.776-0.884 | 0.779-0.885 | pass | no |
| 2 | 30 | lake-mcdonald | 4.58 | 4.63 | 1.0109 | 0.0313 | 0.0316 | 0.949-1.073 | 0.949-1.073 | pass | yes |
| 3 | unpaced | logan-pass | 4.20 | 4.19 | 0.9976 | 0.0337 | 0.0338 | 0.931-1.065 | 0.932-1.065 | pass | yes |
| 3 | unpaced | rising-wolf | 12.01 | 9.64 | 0.8027 | 0.0281 | 0.0279 | 0.747-0.858 | 0.750-0.858 | pass | no |
| 3 | unpaced | lake-mcdonald | 4.58 | 4.49 | 0.9803 | 0.0347 | 0.0346 | 0.912-1.049 | 0.913-1.050 | pass | no |
| 3 | 60 | logan-pass | 4.20 | 4.27 | 1.0167 | 0.0331 | 0.0331 | 0.951-1.082 | 0.952-1.083 | pass | yes |
| 3 | 60 | rising-wolf | 12.01 | 9.58 | 0.7977 | 0.0243 | 0.0243 | 0.749-0.846 | 0.751-0.847 | pass | no |
| 3 | 60 | lake-mcdonald | 4.58 | 4.47 | 0.9760 | 0.0406 | 0.0400 | 0.895-1.057 | 0.899-1.057 | pass | yes |
| 3 | 30 | logan-pass | 4.20 | 4.31 | 1.0262 | 0.0300 | 0.0303 | 0.967-1.086 | 0.970-1.088 | pass | yes |
| 3 | 30 | rising-wolf | 12.01 | 10.00 | 0.8326 | 0.0252 | 0.0250 | 0.783-0.883 | 0.785-0.883 | pass | no |
| 3 | 30 | lake-mcdonald | 4.58 | 4.58 | 1.0000 | 0.0281 | 0.0284 | 0.944-1.056 | 0.946-1.056 | pass | yes |

#### tuning, ot

| rules | pacing | course | control | mind | ratio | SE delta | SE boot | 95% delta | 95% boot | point estimate | interval spans mark |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | logan-pass | 24.84 | 23.52 | 0.9471 | 0.0157 | 0.0155 | 0.916-0.978 | 0.917-0.978 | MISS | yes |
| 2 | unpaced | rising-wolf | 37.15 | 35.51 | 0.9559 | 0.0286 | 0.0285 | 0.899-1.013 | 0.902-1.014 | pass | yes |
| 2 | unpaced | lake-mcdonald | 21.18 | 21.71 | 1.0250 | 0.0184 | 0.0182 | 0.988-1.061 | 0.989-1.061 | pass | no |
| 2 | 60 | logan-pass | 24.84 | 23.63 | 0.9513 | 0.0169 | 0.0170 | 0.918-0.985 | 0.918-0.984 | pass | yes |
| 2 | 60 | rising-wolf | 37.15 | 34.26 | 0.9222 | 0.0262 | 0.0261 | 0.870-0.974 | 0.873-0.974 | MISS | yes |
| 2 | 60 | lake-mcdonald | 21.18 | 21.94 | 1.0362 | 0.0163 | 0.0162 | 1.004-1.069 | 1.005-1.068 | pass | no |
| 2 | 30 | logan-pass | 24.84 | 24.25 | 0.9760 | 0.0140 | 0.0140 | 0.948-1.004 | 0.949-1.004 | pass | yes |
| 2 | 30 | rising-wolf | 37.15 | 36.31 | 0.9774 | 0.0303 | 0.0304 | 0.917-1.038 | 0.918-1.038 | pass | yes |
| 2 | 30 | lake-mcdonald | 21.18 | 22.09 | 1.0430 | 0.0177 | 0.0176 | 1.008-1.078 | 1.009-1.078 | pass | no |
| 3 | unpaced | logan-pass | 26.50 | 26.45 | 0.9979 | 0.0163 | 0.0161 | 0.966-1.030 | 0.967-1.029 | pass | no |
| 3 | unpaced | rising-wolf | 38.26 | 36.11 | 0.9437 | 0.0222 | 0.0221 | 0.900-0.988 | 0.901-0.989 | MISS | yes |
| 3 | unpaced | lake-mcdonald | 22.02 | 21.92 | 0.9953 | 0.0123 | 0.0121 | 0.971-1.020 | 0.972-1.019 | pass | no |
| 3 | 60 | logan-pass | 26.50 | 26.00 | 0.9809 | 0.0151 | 0.0151 | 0.951-1.011 | 0.952-1.011 | pass | no |
| 3 | 60 | rising-wolf | 38.26 | 36.63 | 0.9575 | 0.0244 | 0.0245 | 0.909-1.006 | 0.910-1.005 | pass | yes |
| 3 | 60 | lake-mcdonald | 22.02 | 21.71 | 0.9856 | 0.0118 | 0.0118 | 0.962-1.009 | 0.963-1.009 | pass | no |
| 3 | 30 | logan-pass | 26.50 | 26.14 | 0.9864 | 0.0158 | 0.0158 | 0.955-1.018 | 0.956-1.017 | pass | no |
| 3 | 30 | rising-wolf | 38.26 | 37.16 | 0.9711 | 0.0232 | 0.0233 | 0.925-1.017 | 0.927-1.018 | pass | yes |
| 3 | 30 | lake-mcdonald | 22.02 | 22.17 | 1.0067 | 0.0113 | 0.0113 | 0.984-1.029 | 0.985-1.029 | pass | no |

## 2. The cells are not independent

- Between pacings of the same course and rules, a seed's result correlates 0.26 to 0.63 for falls and 0.35 to 0.65 for overtakes. The control is shared, and part of the mind's race is too.
- Repeating the same paced mind on the same seed correlates only 0.44 to 0.73. So part of a seed's result is timing noise, not the seed.
- Between rule sets about 0.15. Between courses about 0.01. Falls against overtakes in a cell about 0.10.
- Effect: a level mind passes all 18 falls cells 33% of the time at 100 seeds; 18 independent tests with the same single-cell rates would give 23%. The 18 cells are fewer than 18 tests but far more than 3.
- For a level mind the expected number of falls misses at 100 seeds is 1.4 of 18. Two or more misses happen 39% of the time. **So the two held-out falls misses are what a level mind would often show.** Three or more overtakes misses, as on the tuning block, happen only 1.1% of the time for a level mind; that block does not look level on overtakes.

| measure | rules | course | control-mind raw, unpaced | unp-60 | unp-30 | 60-30 | mind-repeat 60 | mind-repeat 30 |
|---|---|---|---|---|---|---|---|---|
| falls | 2 | logan-pass | 0.67 | 0.63 | 0.48 | 0.47 | 0.65 | 0.63 |
| falls | 2 | rising-wolf | 0.15 | 0.46 | 0.44 | 0.49 | 0.50 | 0.61 |
| falls | 2 | lake-mcdonald | 0.89 | 0.48 | 0.26 | 0.37 | 0.71 | 0.59 |
| falls | 3 | logan-pass | 0.71 | 0.61 | 0.49 | 0.57 | 0.67 | 0.69 |
| falls | 3 | rising-wolf | 0.21 | 0.28 | 0.47 | 0.42 | 0.44 | 0.49 |
| falls | 3 | lake-mcdonald | 0.90 | 0.43 | 0.39 | 0.49 | 0.71 | 0.50 |
| ot | 2 | logan-pass | 0.62 | 0.53 | 0.35 | 0.47 | 0.65 | 0.52 |
| ot | 2 | rising-wolf | 0.30 | 0.61 | 0.65 | 0.63 | 0.70 | 0.73 |
| ot | 2 | lake-mcdonald | 0.57 | 0.54 | 0.54 | 0.50 | 0.59 | 0.58 |
| ot | 3 | logan-pass | 0.63 | 0.62 | 0.55 | 0.60 | 0.67 | 0.68 |
| ot | 3 | rising-wolf | 0.43 | 0.61 | 0.54 | 0.59 | 0.64 | 0.66 |
| ot | 3 | lake-mcdonald | 0.68 | 0.53 | 0.49 | 0.53 | 0.60 | 0.59 |

## 3. Chance of passing, by true ratio and seeds

Percent of blocks in which every cell passes. Five-course tables are [estimate].

### falls, all cells pass by point estimate, %, 3 courses

| true ratio | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|
| 1.05 | 0.1 | 0.1 | 0.1 | 0.0 | 0.1 |
| 1.02 | 6.1 | 19.2 | 49.4 | 86.0 | 99.0 |
| 1.00 | 32.6 | 70.4 | 95.7 | 99.9 | 100.0 |
| 0.97 | 83.6 | 98.8 | 100.0 | 100.0 | 100.0 |
| 0.95 | 96.4 | 99.9 | 100.0 | 100.0 | 100.0 |
| 0.90 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |

### ot, all cells pass by point estimate, %, 3 courses

| true ratio | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|
| 0.95 | 0.1 | 0.1 | 0.1 | 0.0 | 0.0 |
| 0.98 | 49.9 | 78.6 | 94.4 | 99.6 | 100.0 |
| 1.00 | 87.2 | 98.1 | 99.9 | 100.0 | 100.0 |
| 1.02 | 97.5 | 99.9 | 100.0 | 100.0 | 100.0 |
| 1.05 | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 |

### both marks, 3 courses

| falls | overtakes | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|---|
| 1.05 | 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.05 | 0.98 | 0.0 | 0.1 | 0.1 | 0.0 | 0.1 |
| 1.05 | 1.00 | 0.0 | 0.1 | 0.1 | 0.0 | 0.1 |
| 1.05 | 1.02 | 0.0 | 0.1 | 0.1 | 0.0 | 0.1 |
| 1.05 | 1.05 | 0.1 | 0.1 | 0.1 | 0.0 | 0.1 |
| 1.02 | 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.02 | 0.98 | 3.2 | 15.3 | 46.9 | 85.6 | 99.0 |
| 1.02 | 1.00 | 5.4 | 19.0 | 49.3 | 86.0 | 99.0 |
| 1.02 | 1.02 | 6.0 | 19.2 | 49.4 | 86.0 | 99.0 |
| 1.02 | 1.05 | 6.1 | 19.2 | 49.4 | 86.0 | 99.0 |
| 1.00 | 0.95 | 0.0 | 0.0 | 0.1 | 0.0 | 0.0 |
| 1.00 | 0.98 | 16.9 | 55.7 | 90.5 | 99.5 | 100.0 |
| 1.00 | 1.00 | 28.9 | 69.2 | 95.6 | 99.9 | 100.0 |
| 1.00 | 1.02 | 31.9 | 70.4 | 95.7 | 99.9 | 100.0 |
| 1.00 | 1.05 | 32.6 | 70.4 | 95.7 | 99.9 | 100.0 |
| 0.97 | 0.95 | 0.1 | 0.1 | 0.1 | 0.0 | 0.0 |
| 0.97 | 0.98 | 42.0 | 77.7 | 94.4 | 99.6 | 100.0 |
| 0.97 | 1.00 | 73.2 | 97.0 | 99.9 | 100.0 | 100.0 |
| 0.97 | 1.02 | 81.6 | 98.7 | 100.0 | 100.0 | 100.0 |
| 0.97 | 1.05 | 83.5 | 98.8 | 100.0 | 100.0 | 100.0 |
| 0.95 | 0.95 | 0.1 | 0.1 | 0.1 | 0.0 | 0.0 |
| 0.95 | 0.98 | 48.3 | 78.5 | 94.4 | 99.6 | 100.0 |
| 0.95 | 1.00 | 84.4 | 98.1 | 99.9 | 100.0 | 100.0 |
| 0.95 | 1.02 | 94.0 | 99.9 | 100.0 | 100.0 | 100.0 |
| 0.95 | 1.05 | 96.3 | 99.9 | 100.0 | 100.0 | 100.0 |
| 0.90 | 0.95 | 0.1 | 0.1 | 0.1 | 0.0 | 0.0 |
| 0.90 | 0.98 | 49.9 | 78.6 | 94.4 | 99.6 | 100.0 |
| 0.90 | 1.00 | 87.2 | 98.1 | 99.9 | 100.0 | 100.0 |
| 0.90 | 1.02 | 97.5 | 99.9 | 100.0 | 100.0 | 100.0 |
| 0.90 | 1.05 | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 |

### falls, all cells pass by point estimate, %, 5 courses, two Rising Wolf stand-ins

| true ratio | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|
| 1.05 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.02 | 0.9 | 6.9 | 32.5 | 80.1 | 98.7 |
| 1.00 | 16.1 | 57.9 | 94.0 | 99.9 | 100.0 |
| 0.97 | 76.3 | 98.4 | 100.0 | 100.0 | 100.0 |
| 0.95 | 95.0 | 99.9 | 100.0 | 100.0 | 100.0 |
| 0.90 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |

### ot, all cells pass by point estimate, %, 5 courses, two Rising Wolf stand-ins

| true ratio | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|
| 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 0.98 | 17.8 | 50.4 | 84.9 | 98.7 | 100.0 |
| 1.00 | 66.5 | 94.3 | 99.8 | 100.0 | 100.0 |
| 1.02 | 93.0 | 99.8 | 100.0 | 100.0 | 100.0 |
| 1.05 | 99.7 | 100.0 | 100.0 | 100.0 | 100.0 |

### both marks, 5 courses, two Rising Wolf stand-ins

| falls | overtakes | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|---|
| 1.05 | 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.05 | 0.98 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.05 | 1.00 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.05 | 1.02 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.05 | 1.05 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.02 | 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.02 | 0.98 | 0.2 | 3.4 | 27.7 | 79.1 | 98.7 |
| 1.02 | 1.00 | 0.6 | 6.5 | 32.4 | 80.1 | 98.7 |
| 1.02 | 1.02 | 0.8 | 6.9 | 32.5 | 80.1 | 98.7 |
| 1.02 | 1.05 | 0.9 | 6.9 | 32.5 | 80.1 | 98.7 |
| 1.00 | 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 1.00 | 0.98 | 2.8 | 29.3 | 80.0 | 98.6 | 100.0 |
| 1.00 | 1.00 | 10.7 | 54.6 | 93.8 | 99.9 | 100.0 |
| 1.00 | 1.02 | 15.0 | 57.8 | 94.0 | 99.9 | 100.0 |
| 1.00 | 1.05 | 16.1 | 57.9 | 94.0 | 99.9 | 100.0 |
| 0.97 | 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 0.97 | 0.98 | 13.6 | 49.7 | 84.9 | 98.7 | 100.0 |
| 0.97 | 1.00 | 50.7 | 92.8 | 99.7 | 100.0 | 100.0 |
| 0.97 | 1.02 | 71.0 | 98.2 | 100.0 | 100.0 | 100.0 |
| 0.97 | 1.05 | 76.1 | 98.4 | 100.0 | 100.0 | 100.0 |
| 0.95 | 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 0.95 | 0.98 | 17.0 | 50.4 | 84.9 | 98.7 | 100.0 |
| 0.95 | 1.00 | 63.3 | 94.2 | 99.8 | 100.0 | 100.0 |
| 0.95 | 1.02 | 88.3 | 99.7 | 100.0 | 100.0 | 100.0 |
| 0.95 | 1.05 | 94.7 | 99.9 | 100.0 | 100.0 | 100.0 |
| 0.90 | 0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| 0.90 | 0.98 | 17.8 | 50.4 | 84.9 | 98.7 | 100.0 |
| 0.90 | 1.00 | 66.5 | 94.3 | 99.8 | 100.0 | 100.0 |
| 0.90 | 1.02 | 93.0 | 99.8 | 100.0 | 100.0 | 100.0 |
| 0.90 | 1.05 | 99.7 | 100.0 | 100.0 | 100.0 | 100.0 |

### per course, its six cells

| mark | course | true ratio | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|---|---|
| falls | logan-pass | 1.05 | 8.7 | 8.6 | 8.7 | 8.7 | 8.6 |
| falls | logan-pass | 1.02 | 41.6 | 60.2 | 80.8 | 95.8 | 99.8 |
| falls | logan-pass | 1.00 | 70.4 | 90.0 | 98.9 | 100.0 | 100.0 |
| falls | logan-pass | 0.97 | 94.7 | 99.7 | 100.0 | 100.0 | 100.0 |
| falls | logan-pass | 0.95 | 99.1 | 100.0 | 100.0 | 100.0 | 100.0 |
| falls | logan-pass | 0.90 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| falls | rising-wolf | 1.05 | 6.8 | 6.6 | 6.7 | 6.6 | 6.5 |
| falls | rising-wolf | 1.02 | 39.7 | 58.4 | 81.5 | 96.3 | 99.9 |
| falls | rising-wolf | 1.00 | 70.6 | 90.5 | 99.1 | 100.0 | 100.0 |
| falls | rising-wolf | 0.97 | 95.7 | 99.7 | 100.0 | 100.0 | 100.0 |
| falls | rising-wolf | 0.95 | 99.4 | 100.0 | 100.0 | 100.0 | 100.0 |
| falls | rising-wolf | 0.90 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| falls | lake-mcdonald | 1.05 | 6.2 | 6.0 | 6.0 | 6.4 | 6.0 |
| falls | lake-mcdonald | 1.02 | 35.1 | 52.8 | 74.5 | 93.2 | 99.4 |
| falls | lake-mcdonald | 1.00 | 64.3 | 86.1 | 97.6 | 99.9 | 100.0 |
| falls | lake-mcdonald | 0.97 | 92.1 | 99.3 | 100.0 | 100.0 | 100.0 |
| falls | lake-mcdonald | 0.95 | 97.9 | 99.9 | 100.0 | 100.0 | 100.0 |
| falls | lake-mcdonald | 0.90 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| ot | logan-pass | 0.95 | 7.3 | 6.7 | 7.3 | 7.1 | 7.0 |
| ot | logan-pass | 0.98 | 88.0 | 98.2 | 100.0 | 100.0 | 100.0 |
| ot | logan-pass | 1.00 | 99.6 | 100.0 | 100.0 | 100.0 | 100.0 |
| ot | logan-pass | 1.02 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| ot | logan-pass | 1.05 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| ot | rising-wolf | 0.95 | 10.9 | 11.1 | 10.8 | 10.7 | 11.2 |
| ot | rising-wolf | 0.98 | 60.5 | 80.4 | 94.5 | 99.6 | 100.0 |
| ot | rising-wolf | 1.00 | 87.7 | 98.1 | 99.9 | 100.0 | 100.0 |
| ot | rising-wolf | 1.02 | 97.5 | 99.9 | 100.0 | 100.0 | 100.0 |
| ot | rising-wolf | 1.05 | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 |
| ot | lake-mcdonald | 0.95 | 7.6 | 7.9 | 7.6 | 7.7 | 7.9 |
| ot | lake-mcdonald | 0.98 | 93.5 | 99.5 | 100.0 | 100.0 | 100.0 |
| ot | lake-mcdonald | 1.00 | 99.8 | 100.0 | 100.0 | 100.0 | 100.0 |
| ot | lake-mcdonald | 1.02 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| ot | lake-mcdonald | 1.05 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |

### per course, both marks, its twelve cells, level mind (1.00/1.00)
logan-pass ['70.2', '90.0', '98.9', '100.0', '100.0']
rising-wolf ['61.4', '88.8', '99.1', '100.0', '100.0']
lake-mcdonald ['64.2', '86.1', '97.6', '99.9', '100.0']


## 4. Smallest number of seeds

| question | 3 courses [run] | 5 courses [estimate] |
|---|---|---|
| level mind passes all falls cells 95% of the time | about 400 | about 420 to 450 |
| level mind passes all overtakes cells 95% of the time | about 160 | about 220 |
| level mind passes everything 95% of the time | about 400 | about 420 to 450 |
| level mind passes everything 80% of the time | about 250 | about 300 |
| mind 10% worse on one course (all its cells) fails 95% of the time | 100 or fewer | 100 or fewer |

- The last row holds for each course, for falls 1.10 and for overtakes 0.90. Fewer than 100 seeds were not tried.
- If the 10% is only in one rule set, or only in one pacing, the all-cells rule still fails it at least 99% of the time at 100 seeds. Many of those failures would be helped by luck in other cells.
- "About" because the 95% line is crossed slowly: 380 seeds give 94.4%, 400 give 95.2% (three courses).

```
n: falls3 ot3 both3 falls5 ot5 both5, level mind, %
120 41.0 90.5 37.4 23.9 75.8 18.2
140 47.9 94.2 45.3 31.6 83.8 26.3
160 57.0 96.3 55.0 41.0 89.1 36.6
180 63.7 97.3 61.9 49.8 92.2 45.8
200 69.2 98.3 68.0 57.5 94.6 54.5
220 74.5 98.5 73.3 63.9 95.6 61.0
240 79.1 99.2 78.4 70.5 97.6 68.8
260 83.5 99.3 83.0 75.4 97.9 73.8
280 86.2 99.5 85.9 79.9 98.2 78.6
340 91.9 99.8 91.7 88.5 99.5 88.1
360 93.6 99.9 93.5 90.6 99.7 90.4
380 94.4 99.9 94.4 92.0 99.7 91.7
400 95.3 99.9 95.2 93.8 99.6 93.4
420 96.4 100.0 96.4 95.1 99.9 95.0
440 96.9 99.9 96.8 95.5 99.9 95.4
460 97.7 100.0 97.6 96.7 100.0 96.7
480 98.2 99.9 98.1 97.4 99.9 97.3
500 98.2 100.0 98.2 97.7 100.0 97.7
```

## 5. What the data say about the real effect

Pacings are averaged per seed, then the 200 seeds are pooled. No test of equal pacings is below p 0.08 in 12 course and rule rows. The two blocks agree except overtakes on Lake McDonald, rules 2 (1.035 tuning, 0.988 held-out, p 0.01); one in twelve is not surprising, but read that pooled row with care. The tuning block was used for tuning, so held-out is also shown alone. The repeat arm adds a second paced run of the same mind and changes nothing.

| measure | rules | course | pooled ratio, mind arm | 95% delta | 95% boot | with repeat arm | 95% | held-out only | 95% | tuning only | 95% | pacing p | block p |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| falls | 2 | logan-pass | 0.991 | 0.952-1.030 | 0.953-1.031 | 0.992 | 0.954-1.030 | 1.004 | 0.945-1.062 | 0.978 | 0.927-1.029 | 0.25 | 0.52 |
| falls | 2 | rising-wolf | 0.836 | 0.804-0.868 | 0.805-0.867 | 0.836 | 0.805-0.867 | 0.858 | 0.812-0.905 | 0.814 | 0.771-0.857 | 0.13 | 0.17 |
| falls | 2 | lake-mcdonald | 1.039 | 0.999-1.078 | 1.000-1.080 | 1.039 | 1.000-1.077 | 1.042 | 0.985-1.098 | 1.036 | 0.980-1.091 | 0.34 | 0.88 |
| falls | 3 | logan-pass | 1.026 | 0.985-1.067 | 0.985-1.067 | 1.021 | 0.982-1.060 | 1.038 | 0.974-1.102 | 1.013 | 0.962-1.065 | 0.31 | 0.56 |
| falls | 3 | rising-wolf | 0.801 | 0.773-0.829 | 0.773-0.829 | 0.804 | 0.777-0.832 | 0.791 | 0.750-0.832 | 0.811 | 0.772-0.850 | 0.29 | 0.49 |
| falls | 3 | lake-mcdonald | 0.977 | 0.936-1.017 | 0.936-1.017 | 0.981 | 0.944-1.018 | 0.968 | 0.907-1.029 | 0.985 | 0.933-1.037 | 0.62 | 0.67 |
| ot | 2 | logan-pass | 0.970 | 0.953-0.986 | 0.953-0.986 | 0.969 | 0.952-0.985 | 0.981 | 0.959-1.004 | 0.958 | 0.934-0.982 | 0.24 | 0.17 |
| ot | 2 | rising-wolf | 0.965 | 0.931-0.999 | 0.932-0.999 | 0.963 | 0.930-0.995 | 0.979 | 0.931-1.027 | 0.952 | 0.904-0.999 | 0.25 | 0.43 |
| ot | 2 | lake-mcdonald | 1.011 | 0.993-1.029 | 0.993-1.029 | 1.009 | 0.991-1.026 | 0.988 | 0.966-1.009 | 1.035 | 1.006-1.064 | 0.68 | 0.01 |
| ot | 3 | logan-pass | 0.980 | 0.961-0.998 | 0.962-0.999 | 0.985 | 0.967-1.003 | 0.971 | 0.944-0.999 | 0.988 | 0.963-1.014 | 0.08 | 0.37 |
| ot | 3 | rising-wolf | 0.983 | 0.954-1.011 | 0.955-1.011 | 0.986 | 0.958-1.013 | 1.009 | 0.969-1.049 | 0.957 | 0.918-0.997 | 0.10 | 0.07 |
| ot | 3 | lake-mcdonald | 0.999 | 0.985-1.012 | 0.985-1.012 | 1.001 | 0.988-1.014 | 1.002 | 0.982-1.021 | 0.996 | 0.977-1.014 | 0.37 | 0.68 |

Per pacing and across rule sets:

```
Per pacing, blocks pooled (mind arm), ratio and delta 95%
falls 2 logan-pass unpaced 0.986 [0.937,1.035]; 60 0.973 [0.928,1.019]; 30 1.014 [0.968,1.060]
falls 2 rising-wolf unpaced 0.816 [0.778,0.855]; 60 0.833 [0.793,0.873]; 30 0.859 [0.819,0.898]
falls 2 lake-mcdonald unpaced 1.046 [0.992,1.101]; 60 1.056 [1.002,1.110]; 30 1.014 [0.967,1.061]
falls 3 logan-pass unpaced 1.015 [0.969,1.061]; 60 1.014 [0.962,1.067]; 30 1.047 [1.000,1.095]
falls 3 rising-wolf unpaced 0.790 [0.753,0.828]; 60 0.795 [0.760,0.830]; 30 0.817 [0.781,0.854]
falls 3 lake-mcdonald unpaced 0.991 [0.942,1.041]; 60 0.963 [0.905,1.021]; 30 0.975 [0.930,1.020]
ot 2 logan-pass unpaced 0.973 [0.951,0.995]; 60 0.960 [0.937,0.982]; 30 0.977 [0.959,0.995]
ot 2 rising-wolf unpaced 0.956 [0.918,0.995]; 60 0.957 [0.920,0.995]; 30 0.982 [0.941,1.022]
ot 2 lake-mcdonald unpaced 1.007 [0.985,1.029]; 60 1.009 [0.987,1.031]; 30 1.016 [0.995,1.038]
ot 3 logan-pass unpaced 0.989 [0.966,1.012]; 60 0.967 [0.945,0.990]; 30 0.983 [0.962,1.004]
ot 3 rising-wolf unpaced 0.964 [0.931,0.998]; 60 0.985 [0.952,1.019]; 30 0.998 [0.966,1.031]
ot 3 lake-mcdonald unpaced 0.994 [0.978,1.011]; 60 0.997 [0.980,1.013]; 30 1.005 [0.989,1.021]

Both rule sets, pacings and blocks pooled
falls logan-pass 1.008 [0.977, 1.039]
falls rising-wolf 0.819 [0.796, 0.842]
falls lake-mcdonald 1.008 [0.977, 1.038]
ot logan-pass 0.975 [0.962, 0.988]
ot rising-wolf 0.974 [0.949, 0.999]
ot lake-mcdonald 1.005 [0.993, 1.017]
```

**Is Lake McDonald, rules 2, really about 5% up on falls?** Not established.

- Best estimate 1.039, 95% interval 0.999 to 1.078. With the repeat arm 1.039, 1.000 to 1.077.
- The four estimates near 1.05 (1.046, 1.050, 1.047, 1.061) are the unpaced and 60 cells of two blocks. The two cells at 30 are 1.011 and 1.016. Within a block they share the control heats and correlate, so they are nearer to two looks than to four.
- The two blocks are independent and agree: 1.036 and 1.042. That is the best evidence of a real small rise.
- Against "no change": p 0.055 before allowing for it being the largest of six course and rule rows; about 0.33 after a Bonferroni factor of 6.
- Against "past the mark": the chance that the true ratio is above 1.05 is about 29%, on a normal approximation with no prior.
- Rules 3 on the same course is 0.977 (0.936 to 1.017). Both rule sets together are 1.008 (0.977 to 1.038).

**Would the present mind pass a fresh block?** Taking the pooled estimates as the truth, it passes everything in 6 to 7% of 100-seed blocks, 16% at 200, 29% at 400 and about 48 to 50% at 800 [estimate]. Lake McDonald falls (32% at 100 seeds) and Rising Wolf overtakes (45%) hold it back most.

## 6. Which ways of judging are decided by luck, and which by the mind

Percent judged a pass on both marks, three courses. "Pooled" means averaged over the three pacings (6 results) or over pacings and rules (3 results). "Not proven worse" fails a result only when its 95% interval is wholly past the mark. "Proven good" passes only when the interval is wholly inside it.

| way of judging | level, 100 | level, 400 | falls +10% on Lake McDonald, 100 | same, 400 | present mind, 100 | present mind, 400 |
|---|---|---|---|---|---|---|
| every cell, point estimate (today) | 29 | 96 | 0 | 0 | 6 | 29 |
| pacings pooled, point estimate | 77 | 100 | 0.4 | 0 | 35 | 67 |
| pacings and rules pooled, point estimate | 96 | 100 | 1.8 | 0 | 86 | 100 |
| every cell, not proven worse | 99 | 100 | 28 | 0.9 | 94 | 98 |
| pacings pooled, not proven worse | 100 | 100 | 42 | 1.7 | 98 | 100 |
| pacings and rules pooled, not proven worse | 100 | 100 | 43 | 1.3 | 100 | 100 |
| every cell, proven good | 0 | 6 | 0 | 0 | 0 | 0 |
| pacings pooled, proven good | 0.4 | 70 | 0 | 0 | 0 | 1.7 |
| pacings and rules pooled, proven good | 21 | 99 | 0 | 0 | 6 | 71 |

- **Decided largely by luck at 100 seeds:** every cell by point estimate, for any mind between about level and the mark on falls. Also "not proven worse", for a mind 10% worse on falls: it lets a quarter to nearly half of such blocks through.
- **Decided by the seed count at 100 seeds, not by the mind:** "proven good" per cell or per rule set. Nearly every mind fails, good or bad. It gives no false passes.
- **Decided by the mind at 100 seeds, for level against 10% worse everywhere on a course:** point estimates pooled over pacings and rules (96% against under 2%).
- **Decided by the mind at 400 seeds:** every cell by point estimate, and "not proven worse" (at most 1.7% of 10%-worse minds pass).
- **Pooling hides part-course faults.** A 10% rise in falls in one rule set only averages to about 5% when rules are pooled, and then passes 43 to 58% of the time at any seed count. A 10% rise at one pacing only is averaged to about 3% when pacings are pooled and mostly passes with enough seeds (76 to 79% at 400). Whether that is a fault or a fair average is part of what the mark means.
- **No way of judging separates minds that are truly near the mark.** Falls between about +2% and +5% need well over 400 seeds: at +2% on every course, all cells pass 6% of the time at 100 seeds, 49% at 400 and 86% at 800.
- Under every "not proven worse" version, both existing blocks pass. Under point estimates pooled over pacings, both existing blocks also pass. Under today's rule both fail. These data have been seen, so none of this is a fresh verdict.

Full table:

### 3 courses

| pooling | rule | truth | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|---|---|
| cell | point | level 1.00/1.00 | 28.9 | 69.2 | 95.6 | 99.9 | 100.0 |
| cell | point | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | better falls .95/1.00 | 84.4 | 98.1 | 99.9 | 100.0 | 100.0 |
| cell | point | falls 1.10 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | falls 1.10 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | falls 1.10 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-bad | level 1.00/1.00 | 99.4 | 99.9 | 100.0 | 100.0 | 100.0 |
| cell | proven-bad | at the marks 1.05/0.95 | 46.0 | 47.0 | 47.3 | 46.7 | 47.2 |
| cell | proven-bad | better falls .95/1.00 | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 |
| cell | proven-bad | falls 1.10 on logan-pass | 30.6 | 9.8 | 0.7 | 0.0 | 0.0 |
| cell | proven-bad | falls 1.10 on rising-wolf | 25.9 | 6.8 | 0.3 | 0.0 | 0.0 |
| cell | proven-bad | falls 1.10 on lake-mcdonald | 27.5 | 9.6 | 0.9 | 0.0 | 0.0 |
| cell | proven-bad | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-bad | overtakes .90 on rising-wolf | 7.3 | 0.6 | 0.0 | 0.0 | 0.0 |
| cell | proven-bad | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | level 1.00/1.00 | 0.0 | 0.1 | 6.1 | 69.1 | 99.4 |
| cell | proven-good | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | better falls .95/1.00 | 0.5 | 27.9 | 83.8 | 99.6 | 100.0 |
| cell | proven-good | falls 1.10 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | falls 1.10 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | falls 1.10 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | level 1.00/1.00 | 77.2 | 95.6 | 99.8 | 100.0 | 100.0 |
| rules | point | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.1 | 0.0 |
| rules | point | better falls .95/1.00 | 97.3 | 99.8 | 100.0 | 100.0 | 100.0 |
| rules | point | falls 1.10 on logan-pass | 0.4 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | falls 1.10 on rising-wolf | 0.2 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | falls 1.10 on lake-mcdonald | 0.4 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-bad | level 1.00/1.00 | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 |
| rules | proven-bad | at the marks 1.05/0.95 | 74.1 | 73.6 | 73.7 | 74.2 | 74.8 |
| rules | proven-bad | better falls .95/1.00 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| rules | proven-bad | falls 1.10 on logan-pass | 42.8 | 16.8 | 1.7 | 0.0 | 0.0 |
| rules | proven-bad | falls 1.10 on rising-wolf | 37.3 | 10.7 | 0.6 | 0.0 | 0.0 |
| rules | proven-bad | falls 1.10 on lake-mcdonald | 42.4 | 16.7 | 1.7 | 0.0 | 0.0 |
| rules | proven-bad | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-bad | overtakes .90 on rising-wolf | 13.2 | 1.3 | 0.0 | 0.0 | 0.0 |
| rules | proven-bad | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | level 1.00/1.00 | 0.4 | 12.1 | 69.5 | 99.1 | 100.0 |
| rules | proven-good | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | better falls .95/1.00 | 26.9 | 76.1 | 97.9 | 100.0 | 100.0 |
| rules | proven-good | falls 1.10 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | falls 1.10 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | falls 1.10 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | point | level 1.00/1.00 | 96.0 | 99.8 | 100.0 | 100.0 | 100.0 |
| course | point | at the marks 1.05/0.95 | 1.5 | 1.4 | 1.5 | 1.5 | 1.4 |
| course | point | better falls .95/1.00 | 99.7 | 100.0 | 100.0 | 100.0 | 100.0 |
| course | point | falls 1.10 on logan-pass | 1.5 | 0.1 | 0.0 | 0.0 | 0.0 |
| course | point | falls 1.10 on rising-wolf | 0.9 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | point | falls 1.10 on lake-mcdonald | 1.8 | 0.1 | 0.0 | 0.0 | 0.0 |
| course | point | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | point | overtakes .90 on rising-wolf | 0.1 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | point | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-bad | level 1.00/1.00 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| course | proven-bad | at the marks 1.05/0.95 | 86.1 | 85.6 | 86.0 | 86.3 | 85.9 |
| course | proven-bad | better falls .95/1.00 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| course | proven-bad | falls 1.10 on logan-pass | 45.4 | 16.0 | 1.1 | 0.0 | 0.0 |
| course | proven-bad | falls 1.10 on rising-wolf | 37.1 | 9.7 | 0.4 | 0.0 | 0.0 |
| course | proven-bad | falls 1.10 on lake-mcdonald | 42.7 | 15.7 | 1.3 | 0.0 | 0.0 |
| course | proven-bad | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-bad | overtakes .90 on rising-wolf | 15.9 | 1.3 | 0.0 | 0.0 | 0.0 |
| course | proven-bad | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | level 1.00/1.00 | 21.2 | 71.5 | 98.6 | 100.0 | 100.0 |
| course | proven-good | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | better falls .95/1.00 | 76.5 | 97.4 | 100.0 | 100.0 | 100.0 |
| course | proven-good | falls 1.10 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | falls 1.10 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | falls 1.10 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |

### 5 courses

| pooling | rule | truth | 100 | 200 | 400 | 800 | 1600 |
|---|---|---|---|---|---|---|---|
| cell | point | level 1.00/1.00 | 10.7 | 54.6 | 93.8 | 99.9 | 100.0 |
| cell | point | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | better falls .95/1.00 | 63.3 | 94.2 | 99.8 | 100.0 | 100.0 |
| cell | point | falls 1.10 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | falls 1.10 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | falls 1.10 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | point | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-bad | level 1.00/1.00 | 98.9 | 99.9 | 100.0 | 100.0 | 100.0 |
| cell | proven-bad | at the marks 1.05/0.95 | 27.0 | 28.9 | 28.6 | 28.7 | 28.3 |
| cell | proven-bad | better falls .95/1.00 | 99.8 | 100.0 | 100.0 | 100.0 | 100.0 |
| cell | proven-bad | falls 1.10 on logan-pass | 30.4 | 9.8 | 0.7 | 0.0 | 0.0 |
| cell | proven-bad | falls 1.10 on rising-wolf | 25.8 | 6.8 | 0.3 | 0.0 | 0.0 |
| cell | proven-bad | falls 1.10 on lake-mcdonald | 27.3 | 9.6 | 0.9 | 0.0 | 0.0 |
| cell | proven-bad | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-bad | overtakes .90 on rising-wolf | 7.3 | 0.6 | 0.0 | 0.0 | 0.0 |
| cell | proven-bad | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | level 1.00/1.00 | 0.0 | 0.0 | 0.9 | 59.7 | 99.3 |
| cell | proven-good | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | better falls .95/1.00 | 0.0 | 3.3 | 59.5 | 98.7 | 100.0 |
| cell | proven-good | falls 1.10 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | falls 1.10 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | falls 1.10 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| cell | proven-good | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | level 1.00/1.00 | 64.3 | 93.8 | 99.8 | 100.0 | 100.0 |
| rules | point | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | better falls .95/1.00 | 92.1 | 99.3 | 100.0 | 100.0 | 100.0 |
| rules | point | falls 1.10 on logan-pass | 0.3 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | falls 1.10 on rising-wolf | 0.2 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | falls 1.10 on lake-mcdonald | 0.4 | 0.1 | 0.0 | 0.0 | 0.0 |
| rules | point | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | point | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-bad | level 1.00/1.00 | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 |
| rules | proven-bad | at the marks 1.05/0.95 | 60.6 | 60.5 | 61.4 | 61.4 | 61.2 |
| rules | proven-bad | better falls .95/1.00 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| rules | proven-bad | falls 1.10 on logan-pass | 42.9 | 16.6 | 1.6 | 0.0 | 0.0 |
| rules | proven-bad | falls 1.10 on rising-wolf | 36.6 | 11.2 | 0.6 | 0.0 | 0.0 |
| rules | proven-bad | falls 1.10 on lake-mcdonald | 42.8 | 16.6 | 1.6 | 0.0 | 0.0 |
| rules | proven-bad | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-bad | overtakes .90 on rising-wolf | 13.7 | 1.2 | 0.0 | 0.0 | 0.0 |
| rules | proven-bad | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | level 1.00/1.00 | 0.0 | 2.3 | 56.7 | 98.9 | 100.0 |
| rules | proven-good | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | better falls .95/1.00 | 3.5 | 45.3 | 93.9 | 100.0 | 100.0 |
| rules | proven-good | falls 1.10 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | falls 1.10 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | falls 1.10 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| rules | proven-good | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | point | level 1.00/1.00 | 94.5 | 99.8 | 100.0 | 100.0 | 100.0 |
| course | point | at the marks 1.05/0.95 | 0.0 | 0.1 | 0.1 | 0.1 | 0.1 |
| course | point | better falls .95/1.00 | 99.3 | 100.0 | 100.0 | 100.0 | 100.0 |
| course | point | falls 1.10 on logan-pass | 1.7 | 0.1 | 0.0 | 0.0 | 0.0 |
| course | point | falls 1.10 on rising-wolf | 1.0 | 0.1 | 0.0 | 0.0 | 0.0 |
| course | point | falls 1.10 on lake-mcdonald | 1.7 | 0.1 | 0.0 | 0.0 | 0.0 |
| course | point | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | point | overtakes .90 on rising-wolf | 0.2 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | point | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-bad | level 1.00/1.00 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| course | proven-bad | at the marks 1.05/0.95 | 77.8 | 77.8 | 77.4 | 78.2 | 77.7 |
| course | proven-bad | better falls .95/1.00 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 |
| course | proven-bad | falls 1.10 on logan-pass | 45.7 | 16.0 | 1.3 | 0.0 | 0.0 |
| course | proven-bad | falls 1.10 on rising-wolf | 37.1 | 9.7 | 0.4 | 0.0 | 0.0 |
| course | proven-bad | falls 1.10 on lake-mcdonald | 42.9 | 16.0 | 1.4 | 0.0 | 0.0 |
| course | proven-bad | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-bad | overtakes .90 on rising-wolf | 15.4 | 1.3 | 0.0 | 0.0 | 0.0 |
| course | proven-bad | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | level 1.00/1.00 | 6.0 | 58.6 | 98.1 | 100.0 | 100.0 |
| course | proven-good | at the marks 1.05/0.95 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | better falls .95/1.00 | 47.5 | 92.3 | 99.9 | 100.0 | 100.0 |
| course | proven-good | falls 1.10 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | falls 1.10 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | falls 1.10 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | overtakes .90 on logan-pass | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | overtakes .90 on rising-wolf | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| course | proven-good | overtakes .90 on lake-mcdonald | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |

Partial regressions and the present mind (three numbers = the worse course is Logan Pass / Rising Wolf / Lake McDonald; columns 100, 200, 400, 800 seeds):

```
3 courses, both marks, % judged a pass; falls 1.10 on one course in only part of it, all else level
cell point rules 2 only ['0.4 / 0.3 / 0.3', '0.2 / 0.1 / 0.1', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
cell point rules 3 only ['0.3 / 0.3 / 0.5', '0.1 / 0.1 / 0.1', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
cell point one pacing, both rules ['0.4 / 0.5 / 0.9', '0.1 / 0.2 / 0.3', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
cell proven-bad rules 2 only ['52.4 / 51.9 / 49.6', '28.9 / 24.9 / 25.8', '6.5 / 5.4 / 5.5', '0.3 / 0.1 / 0.1']
cell proven-bad rules 3 only ['53.0 / 46.3 / 48.7', '30.1 / 22.1 / 27.3', '6.5 / 3.4 / 7.9', '0.3 / 0.1 / 0.5']
cell proven-bad one pacing, both rules ['55.5 / 58.4 / 61.4', '31.6 / 32.7 / 37.4', '7.0 / 7.4 / 12.4', '0.2 / 0.1 / 0.9']
cell proven-good rules 2 only ['0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
cell proven-good rules 3 only ['0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
cell proven-good one pacing, both rules ['0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
rules point rules 2 only ['3.7 / 2.9 / 4.1', '1.0 / 0.7 / 0.6', '0.1 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
rules point rules 3 only ['4.6 / 2.5 / 4.7', '1.0 / 0.5 / 1.3', '0.1 / 0.0 / 0.1', '0.0 / 0.0 / 0.0']
rules point one pacing, both rules ['43.0 / 44.6 / 43.8', '62.4 / 63.8 / 61.6', '77.3 / 79.4 / 76.4', '88.5 / 91.5 / 89.3']
rules proven-bad rules 2 only ['61.1 / 62.1 / 61.7', '36.3 / 33.8 / 34.6', '10.0 / 8.0 / 7.5', '0.4 / 0.3 / 0.1']
rules proven-bad rules 3 only ['63.5 / 55.8 / 64.4', '38.4 / 27.4 / 41.5', '10.7 / 4.2 / 14.3', '0.4 / 0.1 / 1.0']
rules proven-bad one pacing, both rules ['98.6 / 99.0 / 98.5', '99.4 / 99.6 / 99.5', '99.9 / 99.9 / 99.8', '100.0 / 100.0 / 99.9']
rules proven-good rules 2 only ['0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
rules proven-good rules 3 only ['0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0', '0.0 / 0.0 / 0.0']
rules proven-good one pacing, both rules ['0.1 / 0.0 / 0.1', '0.8 / 0.7 / 0.6', '4.9 / 5.4 / 4.9', '15.0 / 20.4 / 15.2']
course point rules 2 only ['46.9 / 45.8 / 48.1', '47.4 / 46.5 / 48.9', '47.7 / 44.4 / 48.6', '46.0 / 42.9 / 47.6']
course point rules 3 only ['49.3 / 50.7 / 48.7', '51.0 / 53.8 / 50.2', '52.5 / 55.0 / 50.5', '54.0 / 58.1 / 49.9']
course point one pacing, both rules ['74.6 / 76.1 / 74.9', '84.3 / 86.9 / 85.4', '92.6 / 94.5 / 92.9', '97.9 / 98.7 / 98.2']
course proven-bad rules 2 only ['97.4 / 96.6 / 97.1', '97.5 / 97.2 / 97.0', '97.3 / 96.7 / 97.2', '96.8 / 96.1 / 97.5']
course proven-bad rules 3 only ['97.8 / 97.7 / 97.3', '97.9 / 98.4 / 97.3', '98.0 / 98.1 / 97.6', '97.9 / 98.4 / 97.8']
course proven-bad one pacing, both rules ['99.6 / 99.6 / 99.7', '99.9 / 99.9 / 99.8', '100.0 / 100.0 / 100.0', '100.0 / 100.0 / 100.0']
course proven-good rules 2 only ['1.1 / 0.7 / 0.8', '2.1 / 1.7 / 1.5', '2.4 / 1.9 / 2.1', '1.9 / 2.0 / 2.4']
course proven-good rules 3 only ['1.1 / 1.0 / 0.9', '2.4 / 2.7 / 1.7', '3.3 / 3.5 / 2.5', '2.9 / 4.2 / 2.8']
course proven-good one pacing, both rules ['4.1 / 3.9 / 3.9', '15.3 / 15.9 / 14.6', '31.2 / 35.8 / 32.2', '54.5 / 62.4 / 55.2']

present mind (pooled estimates taken as true)
cell point ['6.4', '15.6', '29.1', '48.0']
cell proven-bad ['93.5', '96.4', '98.0', '99.4']
cell proven-good ['0.0', '0.0', '0.0', '0.1']
rules point ['34.5', '52.6', '67.4', '83.0']
rules proven-bad ['98.3', '99.1', '99.7', '99.8']
rules proven-good ['0.0', '0.2', '1.7', '6.6']
course point ['85.7', '96.5', '99.6', '100.0']
course proven-bad ['100.0', '100.0', '100.0', '100.0']
course proven-good ['6.0', '27.5', '71.2', '96.8']

measured data under each way
held-out cell falls point misses [('3/30/logan-pass', 1.069)), ('2/60/lake-mcdonald', 1.061))] proven bad 0 proven good 8 of 18
held-out cell ot point misses [] proven bad 0 proven good 11 of 18
held-out rules falls point misses [] proven bad 0 proven good 3 of 6
held-out rules ot point misses [] proven bad 0 proven good 4 of 6
held-out course falls point misses [] proven bad 0 proven good 1 of 3
held-out course ot point misses [] proven bad 0 proven good 3 of 3
tuning cell falls point misses [('2/60/lake-mcdonald', 1.05))] proven bad 0 proven good 9 of 18
tuning cell ot point misses [('2/unpaced/logan-pass', 0.947)), ('2/60/rising-wolf', 0.922)), ('3/unpaced/rising-wolf', 0.944))] proven bad 0 proven good 9 of 18
tuning rules falls point misses [] proven bad 0 proven good 4 of 6
tuning rules ot point misses [] proven bad 0 proven good 3 of 6
tuning course falls point misses [] proven bad 0 proven good 2 of 3
tuning course ot point misses [] proven bad 0 proven good 2 of 3
both cell falls point misses [('2/60/lake-mcdonald', 1.056))] proven bad 0 proven good 11 of 18
both cell ot point misses [] proven bad 0 proven good 12 of 18
both rules falls point misses [] proven bad 0 proven good 4 of 6
both rules ot point misses [] proven bad 0 proven good 5 of 6
both course falls point misses [] proven bad 0 proven good 3 of 3
both course ot point misses [] proven bad 0 proven good 2 of 3
```

## Not verified

- No heat was run. All figures describe build 7329e1d with learning off, eight riders, normal difficulty. The current branch may differ.
- The two later courses were not measured. Every five-course figure is an estimate from Rising Wolf's rows.
- Paced cells depend on the speed of the machine that ran them. That variation between runs of the job is not in these intervals.
- The simulation assumes the true ratio is the same in all cells except where stated, and that the 200 seeds stand for all seeds.
- Bootstrap samples above 200 seeds reuse the same 200 seeds, so rare extreme seeds not in the data are missing.
- Fewer than 100 seeds were not simulated. Overtakes part-course faults were not simulated, only falls.
- The other pass marks in #430 (feature differences, frame times, race-quality bands) were not examined.

## Commands

```
cd <scratch>/p1b/marks
python3 -I load.py                    # rows to data.json, with checks
python3 -I est.py > est.out           # questions 1, 2, 5
flock <worktrees>/.cpu.lock python3 -I luck.py > luck.out     # questions 3, 4, 6
flock <worktrees>/.cpu.lock python3 -I actual.py > actual.out # present mind, count of misses
python3 -I extra.py > extra.out       # finer seed counts, part-course faults; 8 s of CPU, so outside the lock
python3 -I report.py                  # this file
```
