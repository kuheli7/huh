# Huh

[Try the demo](https://kuheli7.github.io/huh/#/demo?code=DB4K) · [View the code](https://github.com/kuheli7/huh)

## Where I lost the thread

At 10:23, I’m staring at a table of marks. The key is roll number and subject. The teacher says the student’s name depends on only part of that key. I need both columns to find my marks. Why would I need just one to find my name?

A tap has two jobs. It tells the teacher when to pause, and it saves the student a place to start revising.

## The tap that tips the count

In this simulated database lecture, seven classmates have tapped in the last two minutes. The teacher’s screen is quiet. I tap **I’m lost**. Eight of us in a room of 32 is enough to trigger the alert. I choose **The example**.

The teacher sees counts and reasons, never names, plus a hint drawn from the most common reason: *try a different example*. They tap **Going over it again**, and that message reaches the phones of everyone who tapped.

My phone asks **Better now?** I can answer without raising my hand. The teacher sees how many of us say it helped and how many are still stuck.

## The line I come back to

After class, I open *Partial dependency* in **My lost moments**. The teacher has checked this demo classmate’s explanation.

> If the key is (roll no, subject), student name only needs roll no.

Three weeks later, Huh gives me a table keyed by student ID and course ID. A student’s name stays the same across courses. Which ID does the name need?

I pick **Only student_id**. I can say why now. Changing the course won’t change the student’s name. The teacher can see how many answered correctly.

## Why this matters

Students hide confusion to avoid looking less able. In a study of 1,092 sixth-graders, students avoided asking for help to "deflect attention from low ability", and did it less where teachers stressed understanding over right answers ([Turner et al., 2002](https://www.apa.org/news/press/releases/2002/03/math-avoidance)). That was a school study; my sessions below are meant to check whether it holds in college lectures.

The moment of confusion is also the best place to start revising, if it is brought back the right way. Being tested beat rereading a week later, 61% against 40%, and rereaders felt falsely sure ([Roediger and Karpicke, 2006](https://source.washu.edu/2006/03/repeated-testtaking-better-for-retention-than-repeated-studying/)). Spaced sessions beat massed ones across 317 experiments ([Cepeda et al., 2006](https://www.yorku.ca/ncepeda/publications/CPVWR2006.html)). So Huh asks a question before it shows any answer, and spaces the check-ins out before the exam.

Live confusion meters already exist: [Understoodit](https://techcrunch.com/2012/05/02/understoodit-lets-students-voice-their-confusion-without-having-to-raise-their-hands/amp/) in 2012, and UMass Lowell's [Comprehension Clicker](https://www.uml.edu/News/stories/2026/comprehension-clicker.aspx) this year. Neither says it keeps the moment for the student. In Huh, the same tap does both jobs. Sources and notes: [research.md](research.md). It fits ConstructEd's *Understand and Diagnose* theme: it shows where understanding breaks, while it breaks.

## What students and teachers told me

<!-- fill from docs/user-study.md after real sessions; do not invent -->

## How I built it

I built Huh in React and TypeScript for ConstructEd 2026. The hosted demo runs the engine in the browser with simulated latency. `npm run server` runs the same engine on a real WebSocket server. The demo data is synthetic. I used AI tools for the felt artwork.

The engine receives a random ID stored on the device, never a name. The teacher gets counts, reason categories, explanations and check aggregates without student IDs. Positive tap and check counts under 3 read **A few**. Small rooms and identifying details in explanation text can still reveal someone. The demo stores the room in the browser.

## How often the alert worked

Huh caught **36.8%** of planted hard topics across 11,520 simulated lectures, and **24.7%** at the demo size of 32. I compared three rules. *Simple* fires at four students and 5% of the room. *Huh* adds one more condition: the count must be four times this class's usual level. *Fixed 20%* waits for a fifth of the room.

| Rule | Recall | False alerts per lecture | Noisy recall | Noisy false alerts per lecture |
| --- | ---: | ---: | ---: | ---: |
| Adaptive (Huh) | 36.8% | 0.0213 | 25.6% | 0.5377 |
| Simple | 38.7% | 0.0232 | 84.4% | 2.6692 |
| Fixed 20% | 2.6% | 0.0014 | 2.4% | 0.0095 |

In quiet rooms, Simple and Huh do about the same. **Post-hoc stress test, added after a reviewer's comparison:** in 4,320 noisy lectures, where students tap for unrelated reasons, Simple cried wolf 2.7 times a lecture and Huh 0.54, just above my target of 0.5. Simple's high noisy recall is flattered by stray taps that happen to land inside a hard topic. [Full results and limits](evaluation-results.md)

A quiet teacher screen can hide a lot of confusion. Even when an alert never fires, my tap still takes me back to that table.
