# Huh demo · 2:30

Record the DB4K demo (https://kuheli7.github.io/huh/#/demo?code=DB4K) in one fresh browser profile with one visitor. Keep **Demo data** visible. Everything except the narrator's own taps is simulated: classmates, replies and evaluation data.

| # | On screen | Narration |
| --- | --- | --- |
| 1 | Landing hero ("Wait, what was that?"), then the demo page: the student's phone on Join, the teacher's laptop beside it. | By the time I can put my confusion into words, the class has moved on. |
| 2 | Join DB4K. The demo opens held at 10:23 on partial dependency: the phone shows the topic and the I'm lost button. | So in Huh, I just tap. Today: partial dependency. Roll number and subject together are the key. So why does my name need only part of it? |
| 3 | Teacher shows 7 of 32, no alert. Tap I'm lost. The message flies across, the count rolls to 8, the alert and hint appear. Zoom on the player timeline: the red bar crosses the alert level line at 10:23. | Seven classmates have tapped. I tap, and that makes eight in two minutes. Against this class's usual level, that's enough: the alert fires, and my moment is saved. |
| 4 | Pick The example. On the teacher screen, press Going over it again. | I add why: the example. The teacher sees counts and reasons, never names, and taps going over it again. |
| 5 | A moment later the phone shows Better now?; answer Yes. The teacher's recovery line updates. | A minute later my phone asks, better now? I say yes. The teacher sees how many feel better, and how many are still stuck. |
| 6 | Title card "After class". Press Next: End class. On the teacher summary, expand partial dependency and mark the roll-number line Correct; its marks-table photo shows. Then My moments on the phone shows the explanation with the photo and "Checked by your teacher". | After class, my moment is waiting, with a classmate's explanation and a photo of the marks table, checked by my teacher. |
| 7 | Title card "Three weeks later". Press Next: 3 weeks later. Open the moment: the question comes before any answer. | Three weeks later, I'm revising for the exam. Huh brings the moment back as a practice question about a table I haven't seen. |
| 8 | Pick quantity: Not quite, with a why per option. Try again, pick product_name: Correct. | Order and product are the key. Which column needs only part of it? I pick quantity. Wrong: it needs both. Product name needs only the product. Only my first try counts. |
| 9 | Teacher summary: the revisit list with the right-first-time counts. | My teacher sees how many got it right first time, so the next class starts where we're still stuck. |
| 10 | Evaluation page: the three rules, then the class-size table. | Every tap is one small message to one shared engine. In eleven thousand simulated lectures, the alert caught about a third of the hard topics, and in small classes it missed most. That's why every student keeps their own moment. |
| 11 | Back to the saved moment, then the logo and kuheli7.github.io/huh. | Even when the room stays quiet, I know where to start. |

## Facts behind the lines

- "That makes eight": DB4K holds at 10:23 with 7 seeded students lost; the visitor's tap makes 8, which meets the threshold of 8.
- "Compares that with this class's usual level": the alert needs at least 4 students, 5% of the room and 4 times the median 2-minute count so far (src/lib/lecture.ts).
- "Counts and reasons, never names": the teacher view is built without ids; counts under 3 are sent as "a few" (src/lib/engine.ts).
- "Timed for spaced revision": check-ins 3 days after, 3 weeks after and 2 days before the exam; "still fuzzy" brings a moment back 2 days later.
- "Only my first try counts": the teacher's check line counts each student's first answer separately from the latest one.
- "Caught about a third": 36.8% recall over 11,520 simulated lectures (docs/evaluation-results.md); 1.5% at 12 students, 24.7% at 32.
- "A table I haven't seen": the check uses an order_items table, not the lecture's marks table.
