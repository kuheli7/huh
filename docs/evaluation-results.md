# Does the alert fire at the right moments?

## Pre-registered results

**Overall recall was 36.8% for huh? and 2.6% for the 20% rule.** The hall prediction failed. With 180 students and 35% participation, huh? caught **62.9%** of planted topics against a predicted minimum of **85%**. The 20% rule caught 0%, as predicted (below 30%).

The other three predictions held.

- In classes of 12, huh? caught 1.5%, below both 25% and the 20% rule’s 8.6%.
- huh? averaged 0.0213 false alerts per lecture, below 0.05. The 20% rule averaged 0.0014.
- On topics caught, huh? averaged 2.57 minutes to alert, within 3 minutes. The 20% rule averaged 3.33 minutes.

The [plan](evaluation-plan.md) counted any alert during a planted topic. Across 11,520 simulated lectures, all 17,280 planted topics counted, including 110 where nobody got lost. Of the detector’s 6,355 hits, 14 came before confusion began.

## Added after seeing the results

This post-hoc analysis uses the same seeds, 576 conditions and rules. A planted topic was **detectable** if at least 4 distinct students tapped in a 2-minute window ending during it. That is the minimum for any rule with a floor of 4. The 20% rule can alert on 3 in a lab.

**8,105 topics (46.9%) were detectable.** Of those, huh? caught 6,355 (78.4%) and the 20% rule caught 149 (1.8%). False alerts still use all lectures and remain 0.0213 and 0.0014 per lecture, respectively.

Participation matters most overall because in 84% of detector misses, too few students tapped together for any rule with that floor to alert.

Each row covers 1,440 planted topics. Participation is the chance a lost student taps. Both recall columns use only detectable topics.

| Students | Participation | Detectable | huh? recall | 20% rule recall |
| ---: | ---: | ---: | ---: | ---: |
| 12 | 20% | 1 (0.1%) | 100% | 100% |
| 12 | 35% | 8 (0.6%) | 100% | 100% |
| 12 | 60% | 56 (3.9%) | 100% | 100% |
| 32 | 20% | 82 (5.7%) | 100% | 0% |
| 32 | 35% | 303 (21.0%) | 99.3% | 1.3% |
| 32 | 60% | 683 (47.4%) | 99.9% | 7.9% |
| 60 | 20% | 476 (33.1%) | 98.7% | 0% |
| 60 | 35% | 941 (65.3%) | 98.9% | 0.1% |
| 60 | 60% | 1,294 (89.9%) | 98.2% | 1.9% |
| 180 | 20% | 1,388 (96.4%) | 24.3% | 0% |
| 180 | 35% | 1,433 (99.5%) | 63.2% | 0% |
| 180 | 60% | 1,440 (100%) | 91.0% | 0% |

In the hall at 35% participation, 99.5% of topics met the floor. The detector’s 5% class-size threshold alone requires at least 9 students there.

## Limits

These students were simulated. The next step is a pilot in one real course to see how often students tap and whether alerts help.

## Amendment 1

**We rejected v2 and kept v1.** In classes of 12, v2 caught 391 of 4,320 planted topics, up from 81 for v1. The gain was **7.18 percentage points**, short of the required **10 points**. We had predicted a 7-point gain.

V2 lowered the alert minimum from 4 students to 3 in classes of up to 12. Both versions used the same taps from 11,520 new simulated lectures across 576 conditions, with 20 new seeds per condition. Each row covers 2,880 lectures and 4,320 planted topics.

| Students | v1 recall | v2 recall | v1 false alerts per lecture | v2 false alerts per lecture |
| ---: | ---: | ---: | ---: | ---: |
| 12 | 1.88% | 9.05% | 0.0000 | 0.0066 |
| 32 | 26.30% | 26.30% | 0.0076 | 0.0076 |
| 60 | 60.76% | 60.76% | 0.0858 | 0.0858 |
| 180 | 58.80% | 58.80% | 0.0028 | 0.0028 |

The other two checks passed. At size 12, v2 produced 19 false alerts in 2,880 lectures, below the limit of 0.1 per lecture. Recall was unchanged at every larger size, within the allowed drop of 2 percentage points. We applied all three checks before rounding.

Run `npx tsx scripts/evaluate.ts --holdout` to reproduce the original results and the paired holdout.
