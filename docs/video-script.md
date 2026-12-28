# Huh demo · about 1:40

Record [DB4K](https://kuheli7.github.io/huh/#/demo?code=DB4K) in one fresh browser profile with one visitor. Use 2 or 5 seconds per lecture minute so the teacher’s acknowledgement stays visible. Keep **Demo data** visible. Classmates, replies and evaluation data are simulated.

| # | On screen | Narration |
| --- | --- | --- |
| 1 | Landing hero ("Wait, what was that?"). Press the bell: the teacher's strip rolls from 7 to 8 of 32 and a red bar rises. | By the time I can put my confusion into words, the class has moved on. |
| 2 | Open on the marks table from the phone if available. Choose Try the demo. Join DB4K on the phone to start the clock. Show 10:20, 10:21 and 10:22 on the player and phone. The count starts at A few and reaches 7 of 32 at 10:23. | Ten twenty, databases. Roll number and subject together are the key. So why does my name need only part of it? A few classmates are already lost. |
| 3 | At 10:23 the demo waits. Tap I'm lost. The message flies across, the count rolls to 8, the alert and hint appear. Zoom on the timeline: the red bar meets the alert line. Show Don't count me, just save it on the saved screen. | I tap. That makes eight in two minutes, four times this class's usual level, so the alert fires. My moment is saved. |
| 4 | Pick The example. On the teacher screen, press Going over it again. Hold on the phone acknowledgement. | I add why: the example. My teacher sees counts and reasons, never names, and goes over it again. |
| 5 | A minute later the phone shows Better now?; answer Yes. The teacher's line updates: asked the 11 who tapped in the last 6 minutes. | A minute later my phone asks: better now? The teacher sees how many feel clearer and how many are still stuck. |
| 6 | Title card "After class". Next: End class. Teacher summary: the side panel (got lost at least once, topics to revisit, explanations to tick). Show Partial dependency and tick the roll-number explanation. On the phone, My moments shows it with the marks-table photo and the teacher's tick. Hold the photo for at least two seconds. | After class, my moment is waiting, with a classmate's explanation and a photo of the marks table, checked by my teacher. |
| 7 | Title card "Three weeks later". Next: 3 weeks later. Show the closed explanations and Show them now. Open the due question. | Three weeks later, I'm revising. Huh brings the moment back as a practice question about a table I haven't seen. |
| 8 | Pick quantity: Not quite, with a why. Try again, pick product_name and show “That’s right.” Show the teacher’s first-try total. | I pick quantity. Wrong: it needs both. Product name needs only the product. Only my first try counts for the class. |
| 9 | Switch to Statistics (CALM). Tap once on Median. Show A few and no alert. End class. Show Median under Explained without an alert. Show the explanation and Suggested practice question. Tick Correct for both. Show the question on the phone. | And when I'm the only one lost? No alert. But a classmate explains it and suggests a question. One tick from my teacher, and that question comes back to me. |
| 10 | Show the three rules on Evaluation, then recall by class size. Hold briefly on How it’s built. Return to the private link on the saved screen. | Every tap is one command to one small engine, in the browser or on a server. In eleven thousand simulated lectures, the alert caught about a third of the hard topics. So a tap is also a bookmark, and it can stay private. |
| 11 | Show “Next” / “5 students and 1 teacher, one to one” / “Then four weeks in two sections of one course”. Close with the logo and kuheli7.github.io/huh. | All of this is simulated so far. Next, real students and a real lecturer. Even when the room stays quiet, I'll know where to start. |

## Facts behind the lines

- Joining DB4K starts the clock at 10:20. It waits at 10:23 for the visitor’s tap. The marks table is a photo attached to a classmate’s explanation.
- "That makes eight": at 10:23, 7 seeded students are lost; the visitor's tap makes 8, which meets the threshold of 8.
- "Four times this class's usual level": the alert needs at least 4 students, 5% of the room and 4 times the median 2-minute count so far (src/lib/lecture.ts).
- "Counts and reasons, never names": the teacher view is built without ids; counts under 3 are sent as "A few" (src/lib/engine.ts).
- "The 11 who tapped in the last 6 minutes": "Better now?" goes to everyone who tapped in the 6 minutes before the teacher's response.
- "Only my first try counts": the teacher's line counts each student's first answer separately from the latest one.
- In CALM, one tap on Median shows “A few” and raises no alert. A classmate explains the topic and suggests a question. The teacher’s **Correct** tick approves both.
- Each tap sends one command to the same engine in the browser demo and on the WebSocket server.
- **Don't count me, just save it** keeps the tap out of all counts, alerts, explanation requests and practice totals.
- The alert caught 36.8% of planted hard topics in 11,520 simulated lectures. Recall was 24.7% at 32 students and 1.5% at 12. See [evaluation results](evaluation-results.md).
- All class data is simulated. The one-to-one sessions and the four-week study are planned.
- The due question uses an order_items table. Explanations stay closed until the student tries the question or selects **Show them now**.
