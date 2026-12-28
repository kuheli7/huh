# Huh

[Try the demo](https://kuheli7.github.io/huh/#/demo?code=DB4K) · [View the code](https://github.com/kuheli7/huh)

The same tap that tells a lecturer I'm lost comes back to me weeks later as a practice question, while I revise.

## Where I lose the thread

I get lost in lectures and don't ask. A concept often clicks only when someone explains it a different way, and by the exam I've forgotten where I got stuck.

The demo tells that story with made-up data. At 10:23, a database lecture shows a table of marks keyed by roll number and subject. The teacher says the student's name depends on only part of that key. I need both columns to find my marks. Why would I need just one to find my name?

## The tap that tips the count

Seven classmates in this simulated room of 32 have tapped in the last two minutes. The teacher's screen is quiet. I tap **I'm lost**, and eight is enough for the alert. I add why: **The example**.

The teacher sees counts and reasons, never names, and a hint from the most common reason: *try a different example*. They tap **Going over it again**. A minute later, the students who just tapped see **Better now?** and answer without raising a hand. The teacher sees how many say it helped and how many are still stuck.

## The question I come back to

After class, *Partial dependency* is waiting in **My lost moments**, with a classmate's one-line explanation that the teacher has checked:

> If the key is (roll no, subject), student name only needs roll no.

Three weeks later, Huh asks about a new table: an order_items table keyed by (order_id, product_id). Which column depends on only part of the key? I pick *quantity*. Wrong: quantity needs both. *product_name* depends on product_id alone. I try again and get it, but Huh counts only my first try for the teacher, so the class result shows what stuck, not what I could look up.

## Why it matters

Students hide confusion so they don't look less able. In a study of 1,092 sixth-graders, students avoided asking for help to "deflect attention from low ability", and did so less where teachers stressed understanding over right answers ([Turner et al., 2002](https://www.apa.org/news/press/releases/2002/03/math-avoidance)). That was a school study. My sessions below check whether it holds in college lectures.

Bringing the moment back as a practice question, not a reread, follows two findings. A week after studying, students who had been tested remembered 61% of a passage, against 40% for those who reread it, and the rereaders felt more sure ([Roediger and Karpicke, 2006](https://source.washu.edu/2006/03/repeated-testtaking-better-for-retention-than-repeated-studying/)). A review of 317 experiments found that the best gap between study sessions grows with how long you need to remember ([Cepeda et al., 2006](https://www.yorku.ca/ncepeda/publications/CPVWR2006.html)). So a moment returns 3 days after the lecture, 3 weeks after, and 2 days before the exam.

Live confusion meters already exist: [Understoodit](https://techcrunch.com/2012/05/02/understoodit-lets-students-voice-their-confusion-without-having-to-raise-their-hands/amp/) in 2012, and UMass Lowell's [Comprehension Clicker](https://www.uml.edu/News/stories/2026/comprehension-clicker.aspx) this year. Neither says it keeps the moment for the student. Huh's bet is that the moment you got lost is a good place to start revising. [Sources](https://github.com/kuheli7/huh/blob/main/docs/research.md)

## What students and teachers told me

<!-- fill from docs/user-study.md after real sessions; do not invent -->

## How I built it

React and TypeScript. Every change in a room, a tap, an explanation, an answer, is a command applied by one pure function, so the hosted demo (in the browser, with simulated network delay) and `npm run server` (a WebSocket server) run the same engine. The demo classmates are synthetic and labelled. I used AI tools for the felt artwork.

A tap carries a random ID kept on the device, never a name. The teacher gets counts, reasons, explanations and check results with no student IDs, and any count under 3 reads **A few**. That lowers the risk, but in a small room the timing of a tap or the words of an explanation can still give someone away.

## How often the alert worked

In 11,520 simulated lectures, Huh's alert caught **37%** of the planted hard topics. In smaller classes it missed most of them: 25% at the demo's 32 students. A stricter test I added afterwards asks whether the alert starts within 3 minutes of the confusion, while there is still time to pause: 27.5% overall and 15% at 32 students. That is why every student keeps their own moment, even when the teacher never gets an alert.

I compared three rules. *Simple* fires at four students and 5% of the room. *Huh* also needs four times the class's usual level. *Fixed 20%* waits for a fifth of the room.

| Rule | Hard topics caught | False alerts per lecture | Caught, noisy rooms | False alerts, noisy rooms |
| --- | ---: | ---: | ---: | ---: |
| Huh | 36.8% | 0.021 | 25.6% | 0.54 |
| Simple | 38.7% | 0.023 | 84.4% | 2.67 |
| Fixed 20% | 2.6% | 0.001 | 2.4% | 0.01 |

In quiet rooms, Simple and Huh do about the same. I added the noisy test after the first run, so it was not planned in advance: when students also tap for unrelated reasons, Simple raised 2.7 false alerts a lecture and Huh 0.54, just over my target of 0.5. Simple's noisy catch rate is inflated by stray taps that happen to land in a hard topic. [Full results and limits](https://github.com/kuheli7/huh/blob/main/docs/evaluation-results.md)

## What I'd test next

A four-week pilot in two sections of the same course, one with Huh. Measured: the share of students who tap at least once, how often the teacher responds to an alert, how many students open a moment before the exam, and first-try scores on exam questions for the tapped topics against the other section. I'd keep going if at least 40% tap, 30% come back to a moment, and the teacher changes what they do at least once a week.
