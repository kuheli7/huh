# Huh demo · about 2:10

Record the demo (https://kuheli7.github.io/huh/#/demo?code=DB4K) in one fresh browser profile with one visitor, at 1 min = 1 s unless a scene says otherwise. Keep **Demo data** visible. Everything except the narrator's own taps is simulated: classmates, replies and evaluation data.

| # | On screen | Narration |
| --- | --- | --- |
| 1 | Landing hero ("Wait, what was that?"). Press the bell: the teacher's strip rolls from 7 to 8 of 32 and a red bar rises. | By the time I can put my confusion into words, the class has moved on. |
| 2 | Try the demo. Join DB4K on the phone. Play: the clock runs 10:20, 10:21, 10:22 on partial dependency while the teacher's count sits at A few, then 7 of 32. | Ten twenty, databases. Roll number and subject together are the key. So why does my name need only part of it? A few classmates are already lost. |
| 3 | At 10:23 the demo waits. Tap I'm lost. The message flies across, the count rolls to 8, the alert and hint appear. Zoom on the timeline: the red bar crosses the alert line. | I tap. That makes eight in two minutes, four times this class's usual level, so the alert fires. My moment is saved. |
| 4 | Pick The example. On the teacher screen, press Going over it again. | I add why: the example. My teacher sees counts and reasons, never names, and goes over it again. |
| 5 | A minute later the phone shows Better now?; answer Yes. The teacher's line updates: asked the 11 who tapped in the last 6 minutes. | A minute later my phone asks: better now? The teacher sees how many feel clearer and how many are still stuck. |
| 6 | Title card "After class". Next: End class. Teacher summary: the side panel (got lost at least once, topics to revisit, explanations to tick). Expand partial dependency, tick the roll-number explanation. On the phone, My moments shows it with the marks-table photo and the teacher's tick. | After class, my moment is waiting, with a classmate's explanation and a photo of the marks table, checked by my teacher. |
| 7 | Title card "Three weeks later". Next: 3 weeks later. Open the moment: the question comes before any answer. | Three weeks later, I'm revising. Huh brings the moment back as a practice question about a table I haven't seen. |
| 8 | Pick quantity: Not quite, with a why. Try again, pick product_name: Correct. | I pick quantity. Wrong: it needs both. Product name needs only the product. Only my first try counts for the class. |
| 9 | Switch the class picker to Statistics (the quiet class). Tap once on Median: no alert, the teacher's count says A few. Jump to after class: the teacher's summary shows Median under Explained without an alert, with a classmate's explanation to tick. | And when I'm the only one lost? No alert. But my moment is still saved, a classmate is still asked to explain it, and the practice question still comes. |
| 10 | Evaluation page: the three rules and the class-size table. Then the How it's built page for one beat. | Under the hood, every tap is one command to one small engine, the same in the browser and on a WebSocket server. In eleven thousand simulated lectures, the alert caught about a third of the hard topics, and in small classes it missed most. That's why every tap is also a private bookmark. |
| 11 | The pilot plan from the write-up, then the logo and kuheli7.github.io/huh. | All of this is simulated so far. Next, real students and a real lecturer. Even when the room stays quiet, I'll know where to start. |

## Facts behind the lines

- "Ten twenty": DB4K starts at 10:20, three minutes before its key moment at 10:23, where the demo waits for the visitor's tap. Play or Next while waiting goes on without the tap.
- "That makes eight": at 10:23, 7 seeded students are lost; the visitor's tap makes 8, which meets the threshold of 8.
- "Four times this class's usual level": the alert needs at least 4 students, 5% of the room and 4 times the median 2-minute count so far (src/lib/lecture.ts).
- "Counts and reasons, never names": the teacher view is built without ids; counts under 3 are sent as "A few" (src/lib/engine.ts).
- "The 11 who tapped in the last 6 minutes": "Better now?" goes to everyone who tapped in the 6 minutes before the teacher's response.
- "Only my first try counts": the teacher's line counts each student's first answer separately from the latest one.
- "A classmate is still asked to explain it": with no alerted topic left to explain, the most-tapped quiet topic is offered instead (explainPrompt in src/lib/lecture.ts).
- "About a third": 36.8% of planted hard topics over 11,520 simulated lectures (docs/evaluation-results.md); 24.7% at 32 students, 1.5% at 12.
- "Simulated so far": no real user sessions are reported in the video. If pilot sessions happen before recording, add one line with their real numbers, in the volunteer's words.
- "A table I haven't seen": the practice question uses an order_items table, not the lecture's marks table.
