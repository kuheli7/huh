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
