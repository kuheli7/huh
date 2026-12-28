# Huh demo · about 1:50

For someone who has never heard of Huh. Classmates, replies and evaluation data are simulated; keep **Demo data** visible.

Look: phone and teacher's screen side by side almost all the time, both labelled. A ring marks what to look at instead of a tight crop. A large step title stays on screen during each step. No database theory.

| # | Step title | On screen | Narration |
| --- | --- | --- | --- |
| 1 | | Home page mascot, then the bell | You're in a lecture. The teacher is explaining something, and you're completely lost. You want to raise your hand, but you just can't. And by the time the exam comes, you've forgotten where you even got stuck. |
| 2 | Huh: a quiet "I'm lost" button | The phone with the button, large | That's what Huh is for. One quiet button that says: I'm lost. |
| 3 | 1. You tap | Both screens. Ring on the button, then the tap | On my phone, I just press it. My teacher's screen updates right away, but my name is never sent. |
| 4 | 2. Your teacher sees how many | Both screens. Ring on 8 of 32, then on the alert and hint | All my teacher sees is a number. Right now, eight out of thirty-two of us are lost. When that many students are struggling, Huh sends an alert, so my teacher can stop, and explain that part again. |
| 5 | 2. Your teacher sees how many | Going over it again, Better now?, then the reply totals | A minute later, my phone asks: better now? And my teacher can see how many of us are still stuck. |
| 6 | 3. A classmate explains | The explanation shows on the phone, then the teacher presses Verify | After class, a classmate who got it writes a short explanation. I can read it right away, next to the moment I got lost. And if my teacher has time, they can mark it as verified. |
| 7 | 4. It comes back before the exam | Practice question, wrong answer with the reason, then right | Then, three weeks later, before the exam, that moment comes back as a question. I get it wrong. I see why. I try again. And now I know exactly what to revise. |
| 8 | Only you are lost? | The quiet class: no alert, explanation, question | But what if I'm the only one lost? No alert goes off. I can still get a classmate's explanation, and a question to practise. |
| 9 | Does the alert work? | Evaluation result, then the engine diagram | Behind all this is one small engine. It runs in the browser, or on a live server. I tested its alert on over eleven thousand simulated lectures. In a class this size, it caught about one in four hard topics. That's why every tap is saved, alert or not. |
| 10 | Next | Plan card | The class you just saw is simulated. Next, I want to try this with real students, and a real teacher. |
| 11 | | Logo and link | So the next time a lecture loses you, don't stay stuck. Just tap. Huh. |

## Facts behind the lines

- "Eight out of thirty-two of us": at 10:23 in DB4K, 7 simulated students have tapped in the last two minutes; the visitor's tap makes 8 and sets off the alert.
- "When that many students are struggling": the alert needs at least 4 students, 5% of the room and 4 times the class's usual two-minute count.
- "My name is never sent": a tap carries a random ID. Counts of lost students under 3 read "A few".
- "The only one lost?": in CALM, a classmate's explanation and suggested question are used once the teacher presses **Verify**.
- "About one in four": 24.7% of planted hard topics in simulated classes of 32, the demo's size; 36.8% across all sizes, 11,520 lectures. See [evaluation results](evaluation-results.md).
- "Next, I want to try this": no real sessions are claimed. If some happen first, add their real numbers.
