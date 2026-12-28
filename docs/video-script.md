# Huh demo · 2:52

For someone who has never heard of Huh. Classmates, replies and evaluation data are simulated and tagged **Demo data**. Scene 9 is a real class on the live server with one test phone, tagged **Test class**.

Look: phone and teacher's screen side by side, both labelled. A ring marks what to look at. A large step title stays on screen during each step. No database theory.

| # | Step title | On screen | Narration |
| --- | --- | --- | --- |
| 1 |  | Home page mascot, one line at a time | You're in a lecture. The teacher is explaining something, and you're completely lost. You want to raise your hand, but you just can't. And by the time the exam comes, you've forgotten where you even got stuck. |
| 2 | Huh: a quiet "I'm lost" button | The phone with the button, large | So I built Huh. It's one quiet button on your phone that says: I'm lost. |
| 3 | 1. You tap | Both screens: my phone, then the teacher's. The tap, then the count goes from 7 to 8 | Let me show you. On the left is my phone. On the right is what my teacher sees. When I get lost, I just tap the button. My teacher's screen updates right away, but my name is never sent. |
| 4 | 2. Your teacher sees how many | Ring on 8 of 32, the reasons, the alert, then **Going over it again** | My teacher sees how many of us are lost, and why. Never who. Right now, it's eight out of thirty-two. That's enough to set off an alert, so my teacher can stop, and explain that part again with a different example. |
| 5 | 3. Better now? | **Better now?** on the phone, then the replies on the teacher's screen | A minute later, my phone asks me: better now? I can say yes, or still lost. So my teacher can see if the second explanation helped. |
| 6 | 4. A classmate explains | A classmate writes the explanation and the question. It shows on my phone. The teacher's screen, large: explanation, question, **Verify both**, **Verified** | After class, Huh asks the classmates who didn't tap to help. One of them explains it in one line, and adds a practice question. I can read the explanation on my phone right away. My teacher reads the explanation and the question, and verifies them together, with one press. |
| 7 | 5. It comes back before the exam | The question, the wrong answer, the reason, the right answer, **Makes sense now?** | Three weeks later, before the exam, that question comes back to me. I get it wrong, but Huh shows me why. So I try again, and this time I get it right. Now I know what I still need to revise. |
| 8 | Only you are lost? | The quiet class: no alert, "A few", a classmate's answer, their question | But what if I'm the only one lost? Then there's no alert, because one tap isn't enough. My teacher's screen just says: a few. It never shows that it's only me. But my moment is still saved. After class, a classmate can still answer, and their explanation comes straight to my phone. Later, their practice question comes back too. So even when I'm the only one lost, I can still get help. |
| 9 | Try it with a real class | A real test class on the live site, tagged **Test class**: create it, the code, a phone joins | And this isn't only a demo. A teacher can start a class on the website, and students join from their own phones by scanning a code. There's nothing to install, and no account to make. |
| 10 | Does the alert work? | The simulation results, then a saved moment | So, does the alert work? I tested it on more than eleven thousand simulated lectures. In a class of thirty-two, it caught about one in four hard topics. If the teacher sets the alert to three students, it catches about half, but with more false alarms. It will never catch everything. That's why Huh saves every tap, even when there's no alert. |
| 11 | What's next | Three lines: simulated class, two friends, a real classroom next | The class you just saw is simulated. Two friends have tried the demo, and I made it clearer because of what they told me. Next, I want to try Huh in a real classroom, with a real teacher. |
| 12 |  | Logo and link | So the next time a lecture loses you, don't stay stuck. Just tap. Huh. |

## Facts behind the lines

- "Eight out of thirty-two": at 10:23 in DB4K, 7 simulated students have tapped in the last two minutes; the visitor's tap makes 8 and sets off the alert.
- "How many of us are lost, and why. Never who": the teacher's screen shows counts and reasons, no names. Fewer than 3 reads "A few".
- "My name is never sent": a tap carries a random ID.
- "Asks the classmates who didn't tap to help": only students who didn't tap on that topic are asked. Nobody has to answer, and in my first live class nobody did.
- "The only one lost": in CALM, a classmate's explanation shows straight away, and their question comes back once the teacher verifies it.
- "Start a class on the website": filmed on the live site. The class was ended afterwards.
- "About one in four" and "about half": 24.7% and 48.9% of planted hard topics in simulated classes of 32, with the usual alert and with the alert at 3. See [evaluation results](evaluation-results.md).
- "Two friends have tried the demo": see [the write-up](devpost.md#what-two-friends-told-me). The [live class](devpost.md#my-first-live-class) with four friends came after this script was written.
