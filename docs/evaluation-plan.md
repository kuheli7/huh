# Does the alert fire at the right moments?

This plan fixes the settings, scoring and predictions before the first run. Run `npx tsx scripts/evaluate.ts` to regenerate `src/data/evaluation.json`. Keep this plan unchanged when reporting results, including any failed predictions.

## Rules

Use both functions from `src/lib/lecture.ts` on the same taps through minute `lecture.length - 1`. Each minute counts distinct students who tapped in that minute or the preceding minute (`WINDOW = 2`).

- `alertMinutes` uses `DETECTOR = { floor: 4, minShare: 0.05, lift: 4, prior: 0.01 }`. The count must reach the maximum of 4, 5% of class size and 4 times the usual level, rounding thresholds up. The usual level is the larger of 1% of class size and the median of prior complete windows ending before the current window starts. An empty history has median zero.
- `fixedAlertMinutes` requires 20% of class size rounded up, with a minimum of 3 (`PRIVACY_FLOOR`).

## Simulated classes

Cross every row below, in order, with the last factor varying fastest. Use the full class size in `simulateClass`. Only the lecture outlines come from `SCENARIOS`. Generate fresh taps and leave the simulator's reason settings at their defaults.

| Factor | Values |
| --- | --- |
| Students | 12, 32, 60, 180 |
| Chance a lost student taps | 0.2, 0.35, 0.6 |
| Stray tap probability per student per minute | 0.002, 0.006 |
| Tap delay in whole minutes, inclusive | [0, 1], [0, 3] |
| Lecture | DB4K (DBMS), ECO1 (economics) |
| Planted topics | 1, 2 |
| Hardness of each planted topic | 0.2, 0.3, 0.4 |

Always plant Partial dependency in DB4K and Cross-price elasticity in ECO1. For two topics, also plant Functional dependencies or The elasticity formula, respectively. All remaining topics have hardness zero.

Use 20 distinct seeds per condition. For zero-based condition index `i`, use `1000000 + 20 * i` through `1000019 + 20 * i`. This gives 576 conditions, 11,520 paired lectures and 17,280 planted topics. The seeds are disjoint from the demo seeds 20261228 and 20261229.

## Scoring

- **Recall** is the fraction of planted topics with any alert minute from topic start inclusive to end exclusive. Count each topic once, even if nobody taps. Include all plants marked by `onset`, even draws with an empty `lostBy` set. Report how many such draws occurred.
- **False alerts per lecture** counts starts of alert episodes in unplanted topics, divided by lectures. An episode is a continuous run of alert minutes. Crossing a topic boundary does not start another episode.
- **Minutes to alert** is the mean first in-topic alert minute minus the simulator's `onset`, over caught topics only. Keep signed differences and count early hits separately. A noise alert before onset can earn credit under this topic-level definition. Report null for delay if nothing was caught.

Pool counts before division overall, by size, by participation and for each size and participation pair. Flag each rule separately in each full condition with recall below 70% or more than 0.5 false alerts per lecture, using unrounded values. With only 20 lectures per condition, flags describe these draws and may change with other seeds.

## Predictions before the run

1. At 180 students and 0.35 participation, detector recall will be at least 85% and fixed-rule recall will be below 30%.
2. At 12 students, detector recall will be below 25% and lower than fixed-rule recall. The detector needs at least four taps here, while the fixed rule needs three.
3. Overall, the detector will average fewer than 0.05 false alerts per lecture.
4. On topics it catches, the detector will first alert within 3 minutes of onset on average.

These simulations test the rules under assumed behaviour. They cannot establish how students tap or whether an alert helps learning. The next step is a pilot in one course.

## Amendment 1 (written after the first run, before testing v2)

In the first run, v1 caught 1.5% of planted topics in classes of 12. The fixed rule caught 8.6%. Four students are a third of that class.

**Proposed rule.** For v2, replace the alert floor of 4 with `max(3, min(4, ceil(0.25 * size)))`. This gives 3 for classes of up to 12 and 4 above 12. Keep everything else the same, including the display privacy floor of 3. Teachers never see an exact tap count of 1 or 2.

**Holdout.** Use 20 new seeds per condition, never used in the first run or the demos. For zero-based condition index `i` in the original order, use `2000000 + 20 * i` through `2000019 + 20 * i` (2,000,000 through 2,011,519 overall). Score both versions on the same taps using the original definitions. Pool counts by class size before division.

**Decision.** Adopt v2 only if all three checks pass on the holdout, before rounding.

- At size 12, v2 recall exceeds v1 recall by at least 10 percentage points.
- At size 12, v2 averages at most 0.1 false alerts per lecture.
- At each of sizes 32, 60 and 180, v2 recall drops by at most 2 percentage points from v1.

Otherwise keep v1 and report v2 as rejected.

**Predictions.** At size 12, I predict 1.5% recall for v1 and 8.5% for v2, a gain of 7 percentage points. I expect 0.005 false alerts per lecture for v2 at that size and a recall change of 0 points at each larger size. I predict rejection because the gain falls short of 10 points.

## Amendment 2

**Post-hoc stress test. Added after a reviewer's comparison.**

The original predictions were pre-specified. The plan and results were committed together, so the git history cannot prove when the predictions were written. The reviewer had already reported the simple rule’s original-grid results when this amendment was written.

**Fair comparison.** Run all three rules on identical taps. The new simple rule requires at least 4 distinct students and at least 5% of the room in the same two-minute window, with no adjustment for past taps. Implement it in the evaluation script. Reuse the original 11,520 lectures for comparison. Show the three rules on the Amendment 1 holdout too, without changing its v1 versus v2 decision.

**Stress test.** Keep the original factor order, lecture outlines, delays, planted topics, hardness and scoring. Replace class sizes with 32, 60 and 180, participation with 0.35 and stray tap probabilities with 0.01, 0.02 and 0.03 per student-minute. Use 20 fresh seeds per condition, from `3000000 + 20 * i` through `3000019 + 20 * i` for zero-based condition index `i`. This yields 216 conditions, 4,320 paired lectures and 6,480 planted topics. Pool counts before division overall, by noise level and by size and noise together. Report recall and false alerts per lecture for all three rules, including any failures. Report early hits because unrelated taps can earn recall credit.

**Predictions before the stress run.** I expect adaptation to keep false alerts below 0.5 per lecture overall, while the simple rule exceeds 0.5 and floods the teacher with alerts. I predict fewer false alerts for the adaptive rule than the simple rule at each pooled noise level, at the cost of lower overall recall. I expect the 20% rule to have the lowest overall recall and fewest false alerts. Compare unrounded rates. This is exploratory and does not change the deployed rule.

**Why these thresholds matter.** These are judgment calls, not teacher-validated limits.

- Below 70% recall, teachers would miss more than three in ten opportunities to pause.
- Above 0.5 false alerts per lecture, a teacher would face more than one needless interruption every two classes on average. This also defines flooding here.
- The original prediction of fewer than 0.05 false alerts would mean fewer than one false start in twenty classes.
- An average delay of at most three minutes aims to catch confusion while the teacher can still revisit the example.
- The hall and lab percentages were forecasts about class size, not acceptance criteria.
- Amendment 1 required a ten-point gain so a teacher would catch at least one extra hard topic in ten in a small lab.
- Its 0.1 cap would limit unnecessary stops to one per ten labs on average.
- Its two-point tolerance would cost larger classes at most one extra missed topic in fifty.
