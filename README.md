# Huh

Huh is a silent, anonymous “I’m lost” button for college lectures that saves the moment for revision.

[Live demo](https://kuheli7.github.io/huh/) · [Try both screens](https://kuheli7.github.io/huh/#/demo?code=DB4K) · [Evaluation](https://kuheli7.github.io/huh/#/evaluation)

## The problem

A student can lose the thread of an example before they know what question to ask. If they stay quiet, the teacher moves on and the next idea builds on a gap. The teacher may first see that gap when marking the exam.

## What it does

### 1. Tell the teacher while there’s time to pause

Join with a class code and tap **I’m lost**. The phone saves the topic and time. Undo a stray tap or pick a reason if you want. The choices are **Too fast**, **The example**, **New word** and **Lost track**.

The teacher sees a rolling two-minute count and a timeline by topic. Each student counts once per window. Below three, positive counts read **A few** and the reason breakdown stays hidden. A spike triggers an alert with a suggestion based on the most common reason.

**Going over it again** lets students who just tapped know the teacher saw the problem. **Next topic** updates the timeline if the teacher gets ahead of schedule. **Mark for recap** saves a topic even if it never triggers an alert.

### 2. Get a classmate’s explanation after class

Huh invites a classmate who didn’t tap during a flagged topic to explain it in one line. Students who tapped there can read the replies in **My lost moments**. Huh ranks replies by **This helped** votes. The teacher can tick **Correct** on a good explanation or **Hide** a misleading one.

**Revisit next class** ranks up to three topics that triggered alerts by their peak counts, then adds any other topics the teacher marked. **Share recap** puts that topic list on students’ phones.

### 3. Try the idea again before the exam

Huh schedules checks three days after class, three weeks after class and two days before the exam, when those dates fit. At **Makes sense now?**, try explaining the idea from memory before revealing the top reply and your private note. **Still fuzzy** schedules another try in two days, or sooner if the exam is close. Checks stop the day before the exam.

## Try three classes

All demo data is synthetic. Each class size below includes you as the first visitor.

| Class | Size | What to try |
| --- | ---: | --- |
| [DB4K · Database lecture](https://kuheli7.github.io/huh/#/demo?code=DB4K) | 32 | Join on the phone. Wait for 10:23 and tap during *Partial dependency*. Watch the count go from 8 to 9 and try **Going over it again**. |
| [LAB7 · Operating systems lab](https://kuheli7.github.io/huh/#/demo?code=LAB7) | 12 | Look for **A few** on the timeline, then tap at 14:22 during *Banker’s algorithm*. |
| [ECO1 · Economics hall](https://kuheli7.github.io/huh/#/demo?code=ECO1) | 180 | Watch *Cross-price elasticity* trigger an alert even though fewer than 20% of the room tap. |

For the full DB4K walkthrough, choose **Done** or **Skip** on the phone, then **End class** above the screens. Open **My lost moments**, choose **Jump 3 weeks**, then **Check now**. On the teacher’s screen, choose **See what to revisit** and **Share recap**. Use **Restart** to reset that room.

## How it’s built

- React 19 and TypeScript render the student and teacher screens. Vite 8 serves the app.
- Each class action sends a command to [one engine](src/lib/engine.ts). Its reducer applies the change or returns a reason for refusing it.
- The engine builds separate views for the teacher’s class counts and each student’s own moments.
- The [alert](src/lib/lecture.ts) needs at least four students, 5% of the class and four times the usual level. Huh takes the median of two-minute counts ending before the current window starts and sets a minimum baseline of 1% of the class.
- The [seeded simulator](src/lib/sim.ts) varies ability, topic difficulty, participation, stray taps and delays.
- The [browser demo](src/lib/store.ts) shares state across tabs through `localStorage` and `BroadcastChannel`.
- The optional [Node WebSocket server](server/index.ts) runs the same engine and sends each connection its role’s view.

## Privacy

There’s no sign-up. A random ID in tab session storage ties taps to later checks. Keep the tab open to keep that identity. The teacher view omits student IDs. The **A few** rule masks small counts on screen. Some underlying totals are still exact.

Notes stay in this browser’s local storage, keyed by class and topic. Anyone sharing that browser profile could see them. The browser demo also stores the whole room locally. Server rooms live in memory and clients declare their own roles. Use synthetic data on a trusted network.

## Evaluation

Both rules saw the same taps from **11,520 simulated lectures** with **17,280 planted hard topics**. Recall is the share of those topics with an alert. A false alert is an alert episode that starts outside a planted topic.

| Rule | Topics caught | Recall | False alerts per lecture | Mean minutes to alert on caught topics |
| --- | ---: | ---: | ---: | ---: |
| Huh | 6,355 | 36.8% | 0.0213 | 2.57 |
| Fixed 20% of the class | 457 | 2.6% | 0.0014 | 3.33 |

**The hall prediction failed.** With 180 students and a 35% chance that a lost student would tap, the prediction was at least 85% recall. Huh caught **62.9%** and the fixed rule caught **0%**. In classes of 12, the fixed rule did better, catching 8.6% against Huh’s 1.5%.

A follow-up analysis found that **84% of Huh’s misses** never reached four distinct students tapping in a two-minute window. That’s the minimum for an alert.

Any alert during a planted topic counted, including 14 Huh alerts before simulated confusion began. The denominator includes 110 topics where nobody got lost. This tests the alert rules under assumed behaviour. Learning outcomes remain untested.

**Amendment 1.** On 11,520 new simulated lectures, lowering the minimum to three taps in classes of 12 raised recall from 1.88% to 9.05%. False alerts stayed below the cap and recall held steady in larger classes. We kept v1 because the 7.18-point gain fell short of the required 10 points.

Read the [evaluation plan](docs/evaluation-plan.md), [results](docs/evaluation-results.md) and [data](src/data/evaluation.json). Run `npx tsx scripts/evaluate.ts` for the original comparison or add `--holdout` to reproduce both runs.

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

## What’s simulated

The hosted demo runs in one browser. The phone and teacher panels share a simulated server with a short artificial delay. DB4K and LAB7 use scripted taps. ECO1 uses a seeded class. All supplied students, taps, explanations, helpful votes and evaluation data are synthetic. The clock runs fast and **Jump 3 weeks** advances the demo day manually.

AI image tools made the felt creature artwork.

## Next steps

Test alert settings for small classes. Add teacher sign-in, host the server and connect exam dates to the course calendar. Then pilot Huh in one course and measure how soon teachers respond and how many saved moments students still mark fuzzy before the exam.

Built for ConstructEd 2026.
