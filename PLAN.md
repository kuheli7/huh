# Huh (working name) · ConstructEd 2026 plan

Deadline: 29 Dec 2026, 11:15 AM IST. Only the Devpost write-up is required; a repo, prototype link and video are optional.

## The one feature someone would pay for

Colleges pay per class so a teacher sees, live and anonymously, the minute the room gets lost, and can explain it again before it snowballs.

## Core flow (the 60-second demo)

1. In a DBMS lecture, a student taps **I'm lost** at 10:23. Nobody sees who tapped.
2. The teacher's screen shows a spike: 9 of 32 lost in the last two minutes, during "Partial dependency".
3. After class, students who weren't lost at 10:23 are asked to explain it in one or two lines, their own way.
4. The lost student's list of lost moments shows those explanations. Three weeks later it asks: does this make sense now?

## Features, ranked by judging impact

| # | Feature | Must-have? |
|---|---|---|
| 1 | One-tap anonymous "I'm lost" during a lecture | Yes |
| 2 | Teacher's live view: lost taps over lecture time, spikes matched to the topic on screen | Yes |
| 3 | Classmate explanations for each spike, from students who weren't lost then | Yes |
| 4 | My lost moments: revision list with the explanations | Yes |
| 5 | Return check before the exam and a few weeks later ("does it make sense now?") | Nice |
| 6 | Optional one-tap reason (too fast, the example, a word I don't know) | Nice |
| 7 | After-class summary for the teacher: the three topics to revisit next class | Nice |
| 8 | Synthetic-class evaluation: does spike detection find the planted confusing topics? | Yes, for the write-up |

## Data

Synthetic only, and labelled as such everywhere: one class of 32 students, a 50-minute DBMS lecture on normalisation, simulated taps and classmate explanations.

## ConstructEd alignment

| Criterion (weight) | What answers it |
|---|---|
| Educational problem (30%) | Students who get lost in class rarely ask, so the gap snowballs and teachers find out at the exam. |
| Creativity (25%) | Lost moments become classmate explanations and a personal revision trail, not just a confusion meter. |
| Quality of prototype (25%) | Working phone and teacher views, tested at 390 px and desktop. |
| Evaluation and planning (20%) | Synthetic-class test of spike detection, stated limits, and a plan for a real classroom pilot. |

## Design

Fixed on 28 Dec 2026: the fuzzy felt creature look in `ui-ref/huh-fuzzy-question-button.png`, with the pages drawn in `design/images/fuzzy-v2/`. Powder blue, navy and tomato red; Bricolage Grotesque for all text (Fraunces for headings is a one-line swap). Every word comes from `design/COPY.md`.

## How the demo works

- One simulated class: 31 made-up students and their scripted taps in `src/lib/lecture.ts`. The visitor who joins is the 32nd.
- Every number on screen is counted from individual taps, never typed in.
- Tabs of the same browser share the state (localStorage and BroadcastChannel). Real phones in a real room would need a small server; that is the next step, not part of this prototype.
