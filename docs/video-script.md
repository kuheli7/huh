# Huh demo · 2:30

Record the DB4K demo (https://kuheli7.github.io/huh/#/demo?code=DB4K) in one fresh browser profile with one visitor. Keep **Demo data** visible. Everything except the narrator's own taps is simulated: classmates, replies and evaluation data.

| # | On screen | Narration |
| --- | --- | --- |
| 1 | Landing hero, then the demo page with the phone on Join. | By the time I can put my confusion into words, the class has moved on. |
| 2 | Join DB4K. The clock runs to 10:23 and holds. Slide line for partial dependency on the phone. | So in Huh, I just tap. Today it's partial dependency. My roll number and subject together are the key. So why does my name depend on only part of it? |
| 3 | Teacher shows 7 of 32, no alert. Tap I'm lost. The message flies across, the count rolls to 8, the alert and hint appear. | Seven classmates have tapped. Watch the teacher's screen as I tap. Eight of us in two minutes. Huh compares that with this class's usual level, so the alert fires, and my moment is saved. |
| 4 | Pick The example. On the teacher screen, press Going over it again. | I add why: the example. The teacher sees counts and reasons, never names, and taps going over it again. |
| 5 | Phone shows Better now?; answer Yes. Teacher recovery line updates. | My phone asks, better now? I say yes. The teacher sees how many feel better, and how many are still stuck. |
| 6 | Title card "After class". End class. On the teacher summary, expand partial dependency and mark the roll-number line Correct. Then My moments on the phone shows it first, with "Checked by your teacher". | After class, I open the moment I saved. A classmate wrote one line, and my teacher marked it correct: the student's name only needs the roll number. |
| 7 | Title card "Three weeks later". Jump 3 weeks. Review: the question, before any answer shows. | Three weeks later, I'm revising for the exam. Huh brings the moment back, timed for spaced revision, with a question in a new table. |
| 8 | Pick Only student_id; the feedback shows. | The key is student ID and course ID. What does the name need? Only the student ID. Now I know I've got it, not just that it felt clear. |
| 9 | Teacher summary: the revisit list with the answered-right counts. | My teacher sees how many answered right, so the next class starts where we're still stuck. |
| 10 | Evaluation page: the three rules, then the noisy-class test. | Every tap is one message to a shared engine, tested on thousands of simulated lectures. The adaptive alert stays quiet in noisy rooms, where a simple rule cries wolf every eighteen minutes. It still misses moments when too few students tap, so next is a real classroom. |
| 11 | Back to the saved moment, then the logo and kuheli7.github.io/huh. | Even when the room stays quiet, I know where to start. |

## Facts behind the lines

- "Eight of us": DB4K holds at 10:23 with 7 seeded students lost; the visitor's tap makes 8, which meets the threshold of 8.
- "Compares that with this class's usual level": the alert needs at least 4 students, 5% of the room and 4 times the median 2-minute count so far (src/lib/lecture.ts).
- "Counts and reasons, never names": the teacher view is built without ids; counts under 3 are sent as "a few" (src/lib/engine.ts).
- "Timed for spaced revision": check-ins 3 days after, 3 weeks after and 2 days before the exam; "still fuzzy" brings a moment back 2 days later.
- "Cries wolf every eighteen minutes": in the noisy-class test (Amendment 2), the simple 4-students-and-5% rule gave 2.67 false alerts per 50-minute lecture; the adaptive rule gave 0.54.
- "Misses moments when too few students tap": overall recall 36.8%; most misses never reached 4 students tapping within 2 minutes.
