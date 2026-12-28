# Huh

Huh is a silent, name-free “I’m lost” button for any class where students have a phone or laptop. It saves the moment for revision.

[Live demo](https://kuheli7.github.io/huh/) · [Video, 2:52](https://youtu.be/dbTmgB8LgJI) · [Try both screens](https://kuheli7.github.io/huh/#/demo?code=DB4K) · [Evaluation](https://kuheli7.github.io/huh/#/evaluation) · [Teacher guide](docs/teacher-guide.md)

![In the database demo, one tap takes the teacher's count from 7 to 8 and sets off the alert. The student picks "The example" and the teacher goes over it again.](docs/media/tap.gif)

Demo data, simulated students.

## The problem

A student can lose the thread of an example before they know what question to ask. If they stay quiet, the teacher moves on and the next idea builds on a gap. The teacher may first see that gap when marking the exam.

Students may stay quiet for fear of being judged. Some tools already save the moment. Echo360’s mobile app saves a confusion flag in the student’s notes. Huh adds a classmate’s explanation, which the teacher can verify, and a practice question that returns at spaced intervals. It works without slides or a recording. See [the research](docs/research.md).

## What it does

### 1. Tell the teacher while there’s time to pause

Join with a class code, or scan the QR code on the teacher’s enlarged join screen, and tap **I’m lost**. The phone saves the topic and time. Undo a stray tap or pick a reason if you want. The choices are **Too fast**, **The example**, **New word** and **Lost track**. **Something else** opens a line for your own words. It stays on your device as a note in **My moments**, and the teacher counts that tap as one without a reason.

![Three phones. First, the I'm lost button. Second, the moment is saved at 10:23 and the phone asks what happened. Third, "The example" is picked and the phone says the teacher is going over it again. Demo data.](docs/media/phones.png)

Huh doesn’t listen to the lecture. The topic comes from the teacher’s plan, so it can be wrong. **Not this?** beside the saved topic moves the tap to another one, or to **A question someone asked**, for five lecture minutes. After **Done**, **Change** opens the saved screen again until the button is ready for the next tap. A question someone asked comes back to you as recall, with your own note. Classmates aren’t asked to explain it. Moving a tap changes no count and no alert the teacher has seen.

To keep the moment private, choose **Save it just for me** instead of the button, or on the saved screen afterwards. A private tap is left out of every count, alert, explanation request and practice total.

The teacher sees a rolling two-minute count and a timeline by topic. Each student counts once per window. Below three, positive counts read **A few** and the reason breakdown stays hidden. A spike triggers an alert with a suggestion based on the most common reason.

When the teacher chooses **Going over it again**, students who tapped in the last few minutes see that on their phones, and a minute later get **Better now?** The teacher sees group totals for who feels better and who is still lost. **Next topic** updates the timeline if the teacher gets ahead of schedule. If a lecture runs late, **Still on this** goes back to the topic the clock just left and takes the taps since then with it. **Mark for recap** saves a topic even if it never triggers an alert.

### 2. Get a classmate’s explanation after class

Huh invites a classmate who didn’t tap during a flagged topic to explain it in one line, optionally with a photo, a PDF, a file or a short voice note. Students who tapped there read the replies in **My moments**, ranked by **This helped** votes. Explanations appear straight away. The teacher can **Verify** a good one or **Hide** a misleading one, and doesn’t have to do either; if nobody explains a topic, it goes on a list the teacher can answer from; attachments reach classmates only once verified, because a voice or handwriting can give someone away.

A topic only one or two students tapped never sets off the alert, but it isn't dropped: once no alerted topic is left to explain, a classmate is asked about the most-tapped quiet one, and the teacher sees it under **Explained without an alert**.

The student who wrote it sees how many classmates it helped, and whether the teacher verified it.

**Revisit next class** ranks up to three topics that triggered alerts by their peak counts, then adds any other topics the teacher marked. Open a topic to see the best explanation and why students got lost there, as counts without names. The breakdown needs at least three lost students, and when one reason stands out there’s a tip for next time. **Share recap** puts that topic list on students’ phones.

![The teacher's page after class: three topics to revisit, a classmate's explanation and practice question, and why students got lost.](docs/media/after-class.png)

### 3. Try the idea again before the exam

Huh schedules checks three days after class, three weeks after class and two days before the exam, when those dates fit. A due question uses a new example. Explanations stay closed until you try it. Choose **Show them now** to read them first. Choose an answer, see why each option is right or wrong, and try again. The teacher sees how many got it right first time, so a retry after reading the answer doesn't count. Teachers can write a question for any topic when they set up a lecture. Where they didn't, a classmate who explains the topic can suggest one, and students get it only after the teacher presses **Verify both**. The question then says it came from a classmate. **Still fuzzy** brings a topic back in two days, or sooner if the exam is close.

![The teacher verifies a classmate's explanation and question. Three weeks later the student gets it wrong, reads why, and gets it right.](docs/media/comes-back.gif)

### Keep practising after a live class

Open **My moments** from the join screen in the same browser. From your first tap, the phone keeps your tapped topics and dates, taps including private ones, visible explanations, practice questions with answers and reasons, reviews and attempts. It keeps the newest 40 classes. **Add to calendar** downloads reminders for the remaining practice days. Each reminder's link carries that one topic, without the student ID, so it opens even after the browser has cleared its storage.

While connected, the phone receives updates such as a teacher verifying or hiding an explanation. If the server forgets the class or is unreachable, practice uses the last copy on the phone. Answers then stay on that phone. The site still needs to load. Another browser won't have the copy, and clearing site data removes it, unless you open it from a calendar reminder. Huh can also be added to a phone's home screen; on an iPhone, that app and Safari keep separate copies.

## Try four classes

All demo data is synthetic. Each class size below includes you as the first visitor. The demo page is a player: **Play** and **Pause**, a speed menu (1 minute = 5, 2, 1 or 0.5 s), **Next** to skip to the next moment, **Back** to the start of a topic, and a timeline you can click, drag or zoom to jump anywhere.

| Class | Size | What to try |
| --- | ---: | --- |
| [DB4K · Database lecture](https://kuheli7.github.io/huh/#/demo?code=DB4K) | 32 | Join on the phone to start the clock at 10:20. It waits at 10:23 on *Partial dependency*. Your tap takes the count from 7 to 8 of 32 and triggers the alert. Follow **What's happening** through the teacher’s response, a classmate’s explanation, and that classmate’s question three weeks later. |
| [LAB7 · Operating systems lab](https://kuheli7.github.io/huh/#/demo?code=LAB7) | 12 | Look for **A few** on the timeline. The lab waits during *Banker’s algorithm* with 3 of 12 lost; your tap makes 4. |
| [ECO1 · Economics hall](https://kuheli7.github.io/huh/#/demo?code=ECO1) | 180 | Watch *Cross-price elasticity* trigger an alert even though fewer than 20% of the room tap. |
| [CALM · Statistics, a quiet class](https://kuheli7.github.io/huh/#/demo?code=CALM) | 30 | Tap on *Median*. You’re the only one lost, so there’s no alert. A classmate explains Median and suggests a practice question. Huh uses the question once the teacher presses **Verify both**. |

For the full DB4K walkthrough, answer **Better now?** and let the clock advance to see the simulated replies. End class and have the teacher verify the explanation about roll number and subject. Find it in **My moments**, go to **3 weeks later** and try the application question. Keep the student tab open throughout.

## How it’s built

- React 19 and TypeScript render the student and teacher screens. Vite 8 serves the app.
- Each class action sends a command to [one engine](src/lib/engine.ts). Its reducer applies the change or returns a reason for refusing it.
- The engine builds separate views for the teacher’s class counts and each student’s own moments.
- The [alert](src/lib/lecture.ts) needs at least four students, 5% of the class and four times the usual level. Huh takes the median of two-minute counts ending before the current window starts and sets a minimum baseline of 1% of the class.
- The [seeded simulator](src/lib/sim.ts) varies ability, topic difficulty, participation, stray taps and delays.
- The hosted [demo](src/lib/store.ts) runs the engine in the browser with simulated latency. Tabs share state through `localStorage` and `BroadcastChannel`.
- Classes you start yourself run on a real [Node WebSocket server](server/index.ts), the same engine, so separate phones can join. Each connection gets its role’s view. Students who tap also get their own practice copy. `npm run server` runs it locally.

## Privacy

No sign-up is required. The tab sends a random ID with actions such as taps and answers. The teacher view omits student IDs and receives counts, reason categories, explanations and check aggregates. Positive tap, reason and check counts under 3 display as **A few**. Reasons stay hidden until at least three students tap. Some totals, including room size, are exact.

Small rooms and identifying details in explanation text can still reveal someone. Anyone who can see a practice reminder in your calendar can open the topic it carries. Notes stay in this browser profile, keyed by class and topic. Anyone sharing that profile could read them, inspect saved moments and answer keys or inspect the hosted demo’s locally stored room. The WebSocket server keeps rooms in memory. Use synthetic data on a trusted network.

## Evaluation

**Huh caught 36.8% of planted hard topics overall and 24.7% in classes of 32, the demo size.** All three rules saw the same taps from 11,520 simulated lectures. The simple rule keeps the minimum of four students and 5% of the room and drops the adjustment for past tapping.

| Rule | Overall recall | Recall at 32 | False alerts per lecture | Mean minutes on hits |
| --- | ---: | ---: | ---: | ---: |
| Adaptive (Huh) | 36.8% | 24.7% | 0.0213 | 2.57 |
| Simple | 38.7% | 24.7% | 0.0232 | 2.53 |
| Fixed 20% | 2.6% | 1.3% | 0.0014 | 3.33 |

Recall counts any alert during a planted topic, even a stray alert before confusion begins. False alerts count episodes starting outside planted topics. The original comparison with 20% was pre-specified. The plan and results were committed together, so the git history cannot prove when the predictions were written. The simple comparison came later.

**Post-hoc stress test. Added after a reviewer's comparison.** In 4,320 new simulated lectures with more unrelated taps, adaptive cut false alerts compared with simple but exceeded the target of 0.5 per lecture. That target was a judgment call to limit needless interruptions to one every two classes on average.

| Rule | Stress recall | False alerts per lecture |
| --- | ---: | ---: |
| Adaptive (Huh) | 25.6% | 0.5377 |
| Simple | 84.4% | 2.6692 |
| Fixed 20% | 2.4% | 0.0095 |

Simple alerted before confusion began on 1,394 of its 5,472 hits. These simulations cannot establish learning gains.

See the [plan](docs/evaluation-plan.md), [results including failed predictions and the rejected small-lab rule](docs/evaluation-results.md) and [data](src/data/evaluation.json). Run `npx tsx scripts/evaluate.ts` to regenerate all runs. Add `--holdout` to verify the saved report.

## Run locally

Use Node.js 22.12 or later. Run these commands from the project root.

```sh
npm i
npm test
npm run dev
```

Open the URL Vite prints and choose **Try the demo**. The browser demo works on its own.

To try the WebSocket server, run `npm run server` in another terminal. Open two tabs using the Vite root URL with these suffixes.

| Tab | Append to the root URL |
| --- | --- |
| Teacher | `?server=ws://localhost:8787#/teacher?code=DB4K` |
| Student | `?server=ws://localhost:8787#/join?code=DB4K` |

For a separate test, run `npm run bots` while the server is running. By default, 30 bot clients join DB4K for 10 seconds and report median and p95 round-trip times. See the [server instructions](server/README.md) for options.

To let phones join across devices, [configure the live server](server/README.md#host-a-test-class) and build the site with `VITE_LIVE_SERVER`. Choose **Start a lecture**, leave **Let students join from their own phones** checked and share the four-character code. Keep the teacher key private. Without that build setting the site still runs locally.

## What’s simulated

The hosted demo classes run in one browser. A class started with **Let students join from their own phones** runs on a free Render server instead: it can take about a minute to wake, holds classes in memory for up to a day and loses them if it restarts. The phone and teacher panels share a simulated server with a short artificial delay. DB4K and LAB7 use scripted taps. ECO1 uses a seeded class. All supplied students, taps, explanations, helpful votes, recovery replies and evaluation data are synthetic. The clock runs fast (1 minute = 5 s by default), and the timeline's **After class**, **3 weeks later** and **Exam** stops advance the demo day.

AI image tools made the felt creature artwork.

## Next steps

[What’s next](https://kuheli7.github.io/huh/#/next) shows the plans on one page. None of them is built yet.

Run the short pilot (5 students and 1 teacher, from a two-page version of the [15-minute session](docs/user-study.md)), then a four-week crossover in two sections of one course, as described in the [write-up](docs/devpost.md). Test alert settings for small classes. Add teacher sign-in, keep classes in a database so a restart can't clear them, and connect exam dates to the course calendar. Then pilot Huh in one course and measure how soon teachers respond and how many saved moments students still mark fuzzy before the exam.

Built for ConstructEd 2026.
