# Huh

[Try the demo](https://kuheli7.github.io/huh/#/demo?code=DB4K) · [View the code](https://github.com/kuheli7/huh)

## Where I lost the thread

At 10:23, I’m staring at a table of marks. The key is roll number and subject. The teacher says the student’s name depends on only part of that key. I need both columns to find my marks. Why would I need just one to find my name?

A tap has two jobs. It tells the teacher when to pause, and it saves the student a place to start revising.

## The tap that tips the count

In this simulated database lecture, seven classmates have tapped in the last two minutes. The teacher’s screen is quiet. I tap **I’m lost**. Eight of us in a room of 32 is enough to trigger the alert. I choose **The example**.

The teacher taps **Going over it again** and covers the subject column. My marks could change from one subject to the next. My name stays the same.

My phone asks **Better now?** I can answer without raising my hand. The teacher sees how many of us say it helped and how many are still stuck.

## The line I come back to

After class, I open *Partial dependency* in **My lost moments**. The teacher has checked this demo classmate’s explanation.

> If the key is (roll no, subject), student name only needs roll no.

Three weeks later, Huh gives me a table keyed by student ID and course ID. A student’s name stays the same across courses. Which ID does the name need?

I pick **Only student_id**. I can say why now. Changing the course won’t change the student’s name. The teacher can see how many answered correctly.

## What students and teachers told me

<!-- fill from docs/user-study.md after real sessions; do not invent -->

## How I built it

I built Huh in React and TypeScript for ConstructEd 2026. The hosted demo runs the engine in the browser with simulated latency. `npm run server` runs the same engine on a real WebSocket server. The demo data is synthetic. I used AI tools for the felt artwork.

The engine receives a random tab ID. The teacher gets counts, reason categories, explanations and check aggregates without student IDs. Positive tap and check counts under 3 read **A few**. Small rooms and identifying details in explanation text can still reveal someone. The demo stores the room in the browser.

## How often the alert worked

Huh caught **36.8%** of planted hard topics across 11,520 simulated lectures and **24.7%** at the demo size of 32. Simple requires four students and 5% of the room. Huh also checks the class’s usual tap rate.

| Rule | Recall | False alerts per lecture | Noisy recall | Noisy false alerts per lecture |
| --- | ---: | ---: | ---: | ---: |
| Adaptive (Huh) | 36.8% | 0.0213 | 25.6% | 0.5377 |
| Simple | 38.7% | 0.0232 | 84.4% | 2.6692 |
| Fixed 20% | 2.6% | 0.0014 | 2.4% | 0.0095 |

**Post-hoc stress test. Added after a reviewer's comparison.** In 4,320 noisy lectures, adaptation reduced false alerts but missed the target of fewer than 0.5 per lecture. Stray taps could count as hits. [Full results and limits](evaluation-results.md)

A quiet teacher screen can hide a lot of confusion. Even when an alert never fires, my tap still takes me back to that table.
