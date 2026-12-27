# Huh

[Try the demo](https://kuheli7.github.io/huh/#/demo?code=DB4K) · [View the code](https://github.com/kuheli7/huh)

## Inspiration

Imagine a lecture on databases. The teacher has just explained why a student’s name depends on only part of a table’s key. You’re still trying to work out what a key is. By the time you can put the question into words, the class has moved on.

As a student, I wanted a way to say I’d lost the thread while I was still figuring out why. If everyone stays quiet, the teacher might only discover the gap when marking the exam. And by revision week, how do I find the exact example that lost me?

I built Huh on my own for ConstructEd 2026. I wanted one tap to tell the teacher when to pause and save my place for revision.

## What it does

I join a lecture with a code and tap **I’m lost**. I can leave it there or pick a reason. In the database demo, I choose **The example**. The teacher sees that 9 of 32 students tapped in the last two minutes during *Partial dependency*. Huh suggests trying a different example. When the teacher taps **Going over it again**, I see that on my phone.

After class, Huh asks a classmate who didn’t tap during that topic to explain it in a line. One demo explanation uses a table keyed by roll number and subject. You only need the roll number to find the student’s name. Suddenly “part of a key” has a concrete meaning.

I can tap **This helped** and save a private note. The teacher can tick a correct explanation, hide a misleading one and share the topics to revisit next class.

Three weeks later, Huh asks **Makes sense now?** I try to explain it from memory before revealing the reply. If I choose **Still fuzzy**, I get another chance before the exam.

## How we built it

I built the screens in React and TypeScript with Vite. One engine checks each command and builds separate views. The teacher gets counts for taps. Each student gets their own saved moments. I use the same engine in the browser demo and on a Node WebSocket server.

I used AI image tools for the felt creature artwork. All demo and evaluation data is synthetic.

## Challenges we ran into

In a lab of twelve, even a small count can draw attention to someone. I made the teacher’s screen show **A few** when just one or two students tap and hold back the reasons until three students tap.

In a hall of 180, waiting for a fifth of the room to tap can mean waiting through the whole lecture. I built an alert that compares the last two minutes with the class’s usual level. It also needs at least four students and five percent of the room.

## Accomplishments that we're proud of

I can show both sides of the same tap, right down to the teacher’s reply appearing on the phone. Even if the room stays quiet and there’s no alert, the student still gets a place to start revising.

## What we learned

I wrote down my predictions before testing both rules on the same 11,520 simulated lectures. Huh caught 36.8% of planted hard topics. A fixed 20% rule caught 2.6% and produced fewer false alerts.

I overestimated the hall result. With 180 students and a 35% chance of tapping when lost, I predicted at least 85% recall and got 62.9%. In classes of twelve, Huh caught just 1.5% against the fixed rule’s 8.6%.

Looking back at all the misses, I found that 84% never reached four students tapping within two minutes. A quiet screen is a poor reason to assume everyone understands.

I tested a minimum of three students on 11,520 new simulated lectures. In classes of twelve, recall rose from 1.88% to 9.05%. False alerts stayed below my limit and larger classes saw no change. I kept the original rule because the gain of 7.18 percentage points fell short of the 10 I’d set before the test.

## What's next for Huh

I want to test a different alert threshold for small classes, add teacher sign-in and run a pilot in one course. I’d measure time to a teacher’s response and the share of saved moments still marked fuzzy before the exam. The simulation can’t tell me whether students learn more.

## Built with

React, TypeScript, Vite, Node.js, WebSockets, ws, BroadcastChannel, localStorage, Vitest, Lucide React
