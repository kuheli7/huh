# Does the alert fire at the right moments?

**Huh caught 36.8% of planted hard topics overall and 24.7% in classes of 32, the demo size.** On the same 11,520 simulated lectures, the simple rule caught 333 more topics and started 22 more false alerts than Huh. At size 32 the two rules had the same number of false alerts. Simple caught 1,068 topics and Huh caught 1,065 out of 4,320.

| Original run | Topics caught | Recall | False starts | False alerts per lecture | Mean minutes to alert | Early hits |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Adaptive (Huh) | 6,355 | 36.8% | 245 | 0.0213 | 2.57 | 14 |
| Simple | 6,688 | 38.7% | 267 | 0.0232 | 2.53 | 16 |
| Fixed 20% | 457 | 2.6% | 16 | 0.0014 | 3.33 | 0 |

The [plan](evaluation-plan.md) pre-specified the adaptive and 20% comparison. The plan and results were committed together, so the git history cannot prove when the predictions were written. The simple comparison was added after a reviewer reported its results.

## What counted

Each rule saw the same distinct students tapping in each two-minute window. **Simple** needs at least four students and at least 5% of the room. **Adaptive** adds a requirement of four times the usual count, the median of earlier complete windows with a minimum of 1% of the class. **Fixed 20%** needs at least a fifth of the room and at least three students.

Recall credits any alert during a planted topic, even if it began earlier. All 17,280 planted topics count, including 110 where nobody got lost. Delay averages the first in-topic alert minute minus onset for hits only. A false alert is a continuous run of alert minutes starting outside a planted topic. Repeated minutes in that run cost nothing extra.

In the comparison tables below, each pair is **recall / false alerts per lecture**. Counts were pooled before division.

| Students | Adaptive | Simple | Fixed 20% |
| ---: | ---: | ---: | ---: |
| 12 | 1.5% / 0.0000 | 1.5% / 0.0000 | 8.6% / 0.0056 |
| 32 | 24.7% / 0.0069 | 24.7% / 0.0069 | 1.3% / 0.0000 |
| 60 | 61.9% / 0.0757 | 62.8% / 0.0809 | 0.6% / 0.0000 |
| 180 | 59.1% / 0.0024 | 65.8% / 0.0049 | 0.0% / 0.0000 |

## Pre-specified predictions

- **Hall prediction failed.** At 180 students and 35% participation, adaptive recall was 62.9%, short of 85%. Simple caught 71.5%. Fixed caught 0%, below the predicted 30% ceiling.
- **Lab prediction held.** At 12 students, adaptive recall was below 25% and lower than fixed. These percentages were forecasts about class size.
- **False alert prediction held.** Adaptive stayed below 0.05 per lecture, fewer than one needless interruption in twenty classes on average.
- **Delay prediction held.** Adaptive averaged less than three minutes on hits. That gives a teacher a chance to revisit the example while it is still current.

We flagged recall below 70% because teachers would miss more than three chances to pause in ten. We flagged more than 0.5 false alerts per lecture because this would interrupt more than once every two classes on average. These cutoffs were judgment calls. Of 576 conditions, 427 fell below the recall target for adaptive, 417 for simple and 576 for fixed. None exceeded the false alert limit. Each condition has just 20 lectures.

## Amendment 4. Post-hoc: a teacher lowers the alert to 3

The live screen lets a teacher choose when to be alerted, with 3 students as the lowest choice. This asks what that choice does in a class of 32, on the same simulated lectures as before. It was run once, after everything else. No other setting was tried, and the suggested rule didn't change.

| Class of 32 | Measure | Suggested rule | Alert at 3 | Change (95% interval) |
| --- | --- | ---: | ---: | ---: |
| Normal rooms, 2,880 lectures | Hard topics caught | 24.7% | 48.9% | +24.3 points (23.0 to 25.6) |
| | Caught within 3 minutes | 15.4% | 33.4% | +18.0 points (16.9 to 19.1) |
| | False alerts per lecture | 0.007 | 0.091 | +0.084 (0.073 to 0.095) |
| Noisy rooms, 1,440 lectures | Hard topics caught | 35.2% | 86.0% | +50.7 points (48.4 to 53.0) |
| | False alerts per lecture | 0.49 | 2.67 | +2.18 (2.08 to 2.29) |

In normal rooms, with few stray taps, 3 catches about twice as many hard topics for about one more false alert every 12 lectures. In noisy rooms it's a bad trade: 2.7 false alerts a lecture, far over our limit of 0.5. The noisy gain is also inflated, because stray taps set off 315 alerts before the hard part began, against 42 with the suggested rule. So 3 stays the teacher's choice, not the default.

Run `npx tsx scripts/alert-at-3.ts` to reproduce it. The script first checks that it gets the published counts for the suggested rule. Intervals come from 2,000 paired bootstrap draws of whole lectures.

## Amendment 3. Post-hoc: alerts in time to help

A reviewer asked whether alerts came soon enough for a teacher to pause. We defined this measure after seeing the results. We counted each of the original 17,280 hard topics once if a new alert episode started during the topic, from the onset of confusion through three minutes later, inclusive. Consecutive alert minutes form one episode, even across topic boundaries.

| Rule | Caught in time overall | 32 students | 180 students | Median delay overall |
| --- | ---: | ---: | ---: | ---: |
| Adaptive | 27.5% | 15.4% | 47.7% | 2 min |
| Simple | 29.1% | 15.4% | 53.3% | 2 min |
| Fixed 20% | 1.4% | 0.6% | 0.0% | 3 min |

Median delay uses the first alert minute in the topic minus onset for every topic caught under the original definition, including early and late alerts.

Adaptive caught 36.8% of hard topics by the original measure and 27.5% in time. Simple caught 276 more topics in time overall, but only three more in classes of 32 (667 versus 664). The simulation cannot tell us whether three minutes leaves enough time to help.

## Amendment 2. Post-hoc stress test

**Added after a reviewer's comparison**

Adaptation reduced false alerts at every pooled noise level, but **failed to stay below 0.5 per lecture overall**. Both adaptive and simple exceeded that limit. Adaptive gave up substantial recall. With 180 students at the highest noise level it caught just 0.1% of planted topics.

| Stray tap chance per student-minute | Adaptive | Simple | Fixed 20% |
| --- | ---: | ---: | ---: |
| 1% | 43.8% / 0.2479 | 70.8% / 0.4042 | 0.3% / 0.0000 |
| 2% | 23.4% / 0.5646 | 87.1% / 3.1458 | 1.8% / 0.0014 |
| 3% | 9.7% / 0.8007 | 95.4% / 4.4576 | 5.1% / 0.0271 |
| Overall | 25.6% / 0.5377 | 84.4% / 2.6692 | 2.4% / 0.0095 |

All other stress predictions held. Simple exceeded the limit, adaptive had lower recall than simple, and fixed had the lowest recall and fewest false alerts. Noise inflated apparent success. Of the 5,472 topics simple caught, **1,394** had an alert before confusion began. This happened on 70 of 1,660 adaptive hits and 1 of 156 fixed hits. Even an on-time hit could come from unrelated taps.

The stress test used 35% participation and 20 fresh seeds per condition. Its 216 conditions yielded 4,320 simulated lectures and 6,480 planted topics, including two with no lost students. Each row below covers 480 lectures and 720 topics. The mix of classes differs from the original run. Compare rules within each run.

| Students | Noise | Adaptive | Simple | Fixed 20% |
| ---: | ---: | ---: | ---: | ---: |
| 32 | 1% | 33.5% / 0.1021 | 33.8% / 0.1063 | 0.8% / 0.0000 |
| 32 | 2% | 48.3% / 0.6458 | 63.1% / 0.8917 | 4.7% / 0.0042 |
| 32 | 3% | 23.9% / 0.7146 | 86.5% / 2.4875 | 11.3% / 0.0750 |
| 60 | 1% | 64.7% / 0.6000 | 84.7% / 0.8583 | 0.1% / 0.0000 |
| 60 | 2% | 20.4% / 0.6208 | 98.3% / 3.8521 | 0.6% / 0.0000 |
| 60 | 3% | 5.0% / 0.8000 | 99.7% / 5.7146 | 4.2% / 0.0063 |
| 180 | 1% | 33.1% / 0.0417 | 94.0% / 0.2479 | 0.0% / 0.0000 |
| 180 | 2% | 1.5% / 0.4271 | 99.9% / 4.6938 | 0.0% / 0.0000 |
| 180 | 3% | 0.1% / 0.8875 | 100.0% / 5.1708 | 0.0% / 0.0000 |

## Post-hoc analysis of the original misses

Only 8,105 of 17,280 topics (46.9%) reached four distinct students in a two-minute window ending during the topic. **84% of adaptive misses** fell below this minimum. Among topics reaching it, adaptive caught 78.4%, simple caught 82.5% and fixed caught 1.8%. Fixed can also alert on three in a lab. Conditioning on four excludes those hits. False alerts still use all lectures.

Each row covers 1,440 planted topics. Participation is the chance a lost student taps. The three recall columns use only the subset meeting the minimum.

| Students | Participation | Met minimum | Adaptive | Simple | Fixed 20% |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 12 | 20% | 1 (0.1%) | 100.0% | 100.0% | 100.0% |
| 12 | 35% | 8 (0.6%) | 100.0% | 100.0% | 100.0% |
| 12 | 60% | 56 (3.9%) | 100.0% | 100.0% | 100.0% |
| 32 | 20% | 82 (5.7%) | 100.0% | 100.0% | 0.0% |
| 32 | 35% | 303 (21.0%) | 99.3% | 100.0% | 1.3% |
| 32 | 60% | 683 (47.4%) | 99.9% | 100.0% | 7.9% |
| 60 | 20% | 476 (33.1%) | 98.7% | 100.0% | 0.0% |
| 60 | 35% | 941 (65.3%) | 98.9% | 100.0% | 0.1% |
| 60 | 60% | 1,294 (89.9%) | 98.2% | 100.0% | 1.9% |
| 180 | 20% | 1,388 (96.4%) | 24.3% | 31.1% | 0.0% |
| 180 | 35% | 1,433 (99.5%) | 63.2% | 71.8% | 0.0% |
| 180 | 60% | 1,440 (100.0%) | 91.0% | 96.1% | 0.0% |

## Amendment 1. Small labs

**We rejected v2 and kept the adaptive rule.** On 11,520 fresh simulated lectures, v2 lowered the minimum from four students to three for classes of up to 12. Each row covers 2,880 lectures and 4,320 planted topics. The additional simple and fixed comparisons did not enter the decision.

| Students | Adaptive (v1) | Simple | Fixed 20% | Adaptive v2 |
| ---: | ---: | ---: | ---: | ---: |
| 12 | 1.88% / 0.0000 | 1.88% / 0.0000 | 9.17% / 0.0066 | 9.05% / 0.0066 |
| 32 | 26.30% / 0.0076 | 26.32% / 0.0080 | 1.67% / 0.0000 | 26.30% / 0.0076 |
| 60 | 60.76% / 0.0858 | 61.76% / 0.0899 | 0.81% / 0.0000 | 60.76% / 0.0858 |
| 180 | 58.80% / 0.0028 | 65.65% / 0.0083 | 0.00% / 0.0000 | 58.80% / 0.0028 |

The three limits were judgment calls applied before rounding.

- **Gain failed.** Ten percentage points would catch one extra hard topic in ten. At size 12 the gain was 7.18 points, from 81 hits to 391. We predicted seven points and rejection.
- **False alerts passed.** A cap of 0.1 would limit unnecessary interruptions to one in ten labs on average. We saw 19 in 2,880 labs.
- **Larger classes passed.** The two-point tolerance protected teachers from missing more than one additional topic in fifty. Recall was unchanged at every larger size.

## Limits and reproduction

These are synthetic demo data. The simulation does not measure actual willingness to tap, teachers’ responses, “Better now?” replies, performance on application questions or learning gains. The [formative session](user-study.md) can test usability.

Run `npx tsx scripts/evaluate.ts` to regenerate [the data](../src/data/evaluation.json) for all three runs. Add `--holdout` to check the regenerated report against the saved one.
