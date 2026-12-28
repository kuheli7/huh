# Huh

[Try the demo](https://kuheli7.github.io/huh/#/demo?code=DB4K) · [View the code](https://github.com/kuheli7/huh)

The same tap that tells a lecturer I'm lost comes back to me weeks later as a practice question, while I revise.

## Where I lose the thread

I get lost in lectures and don't ask. A concept often clicks only when someone explains it a different way, and by the exam I've forgotten where I got stuck.

It compounds. In databases, transitive dependency builds on partial dependency, and BCNF builds on both. Miss one explanation and the next three topics sit on a gap. Three weeks later I know I'm weak at normalisation, but not where it started.

The demo tells that story with made-up data. At 10:23, a database lecture shows a table of marks keyed by roll number and subject. The teacher says the student's name depends on only part of that key. I need both columns to find my marks. Why would I need just one to find my name?

## The tap that tips the count

Seven classmates in this simulated room of 32 have tapped in the last two minutes. The teacher's screen is quiet. I tap **I'm lost**, and eight is enough for the alert. I add why: **The example**.

The teacher sees counts and reasons, never names, and a hint from the most common reason: *try a different example*. They tap **Going over it again**. A minute later, the students who just tapped see **Better now?** and answer without raising a hand. The teacher sees how many say it helped and how many are still stuck.

## The question I come back to

After class, *Partial dependency* is waiting in **My lost moments**, with a classmate's one-line explanation and a photo of a marks table, both checked by the teacher:

> If the key is (roll no, subject), student name only needs roll no.

Classmates can add a photo, a PDF or a short voice note. Those reach other students only after the teacher checks them, because a voice or handwriting can give someone away.

Three weeks later, Huh asks about a new table: an order_items table keyed by (order_id, product_id). Which column depends on only part of the key? I pick *quantity*. Wrong: quantity needs both. *product_name* depends on product_id alone. I try again and get it, but Huh counts only my first try for the teacher, so a retry after reading why doesn't inflate the class result.

## When I'm the only one lost

Sometimes nobody else taps, and the teacher never gets an alert. My moment is still saved and comes back later, like any other, and after class a classmate is still asked to explain that topic, for the teacher to check. Try the [quiet class](https://kuheli7.github.io/huh/#/demo?code=CALM): one student taps, no alert, and the practice question still arrives.

## Why it matters

Students stay quiet so they don't look less able. In a survey of 417 undergraduates in large US science classes, "over half of students reported that they never ask or answer questions", and fear of being judged was a main reason ([Nadile et al., 2021](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0243731)).

Not every student wants to message the teacher, even anonymously. Rain Classroom, used in Chinese universities, has an anonymous "I don't understand" button and a private "Bookmark". Interviews there found that many students bookmark confusing slides to review later instead. Bookmarks also save key slides, so the ten times more Bookmark clicks are not all confusion ([Chen and Kizilcec, L@S 2020](https://rene.kizilcec.com/wp-content/uploads/2020/06/chen2020confusion.pdf)). Huh starts from that: the tap is first my own bookmark, and the teacher only ever sees it inside a count.

Bringing the moment back as a practice question, not a reread, follows two findings. A week after studying, students who had been tested remembered 61% of a passage, against 40% for those who reread it, and the rereaders felt more sure ([Roediger and Karpicke, 2006](https://source.washu.edu/2006/03/repeated-testtaking-better-for-retention-than-repeated-studying/)). A review of 317 experiments found that the best gap between study sessions grows with how long you need to remember ([Cepeda et al., 2006](https://www.yorku.ca/ncepeda/publications/CPVWR2006.html)). So a moment returns 3 days after the lecture, 3 weeks after, and 2 days before the exam.

Live confusion signals already exist: Rain Classroom, [Understoodit](https://techcrunch.com/2012/05/02/understoodit-lets-students-voice-their-confusion-without-having-to-raise-their-hands/amp/) (2012), UMass Lowell's [Comprehension Clicker](https://www.uml.edu/News/stories/2026/comprehension-clicker.aspx) (2026) and Echo360's [Confusion Flag](https://support.echo360.com/hc/en-us/articles/11077695519885), whose [mobile app](https://support.echo360.com/hc/en-us/articles/11062577212685-EchoVideo-Using-Bookmarks-and-Confusion-Flags-in-the-Mobile-App) also saves the flag to the student's notes. Huh's difference: it works in any room with no slides or lecture capture, the teacher sees only a count, and the moment returns as spaced practice with a classmate's checked explanation, not a spot in a recording to rewatch. [Sources](https://github.com/kuheli7/huh/blob/main/docs/research.md)

## How I built it

React and TypeScript. Every change in a room (a tap, an explanation, an answer) is a command applied by one pure function, so the hosted demo and `npm run server` (a WebSocket server) run the same engine. Demo classmates are synthetic and labelled; attached photos and voice notes stay in the browser. I used AI tools for the felt artwork.

A tap carries a random ID kept on the device, never a name. The teacher gets counts, reasons, explanations and check results with no student IDs, and any count under 3 reads **A few**. That makes Huh name-free, not anonymous: in a small room the timing of a tap or the words of an explanation can still give someone away.

The teacher's only required job is to start the lecture and glance at the count. Moving to the next topic, ticking explanations and writing practice questions are optional. A topic without a question comes back as a recall prompt instead: what was the key idea?

## How often the alert worked

In 11,520 simulated lectures, Huh's alert caught **37%** of the planted hard topics. In smaller classes it missed most of them: 25% at the demo's 32 students. A stricter test I added afterwards asks whether the alert starts within 3 minutes of the confusion, while there is still time to pause: 27.5% overall and 15% at 32 students.

Most misses come from too few taps: 84% of missed topics never had four students tap within two minutes. Where four did, the alert caught 78%. That is why every student keeps their own moment, alert or not.

I compared three rules. *Simple* fires at four students and 5% of the room. *Adaptive*, the rule Huh uses, also needs four times the class's usual level. *Fixed 20%* waits for a fifth of the room.

| Rule | Hard topics caught | False alerts per lecture | Caught, noisy rooms | False alerts, noisy rooms |
| --- | ---: | ---: | ---: | ---: |
| Adaptive (Huh) | 36.8% | 0.021 | 25.6% | 0.54 |
| Simple | 38.7% | 0.023 | 84.4% | 2.67 |
| Fixed 20% | 2.6% | 0.001 | 2.4% | 0.01 |

Why not the simpler rule? In quiet rooms the two do about the same. In a noisy test I added after the first run (not planned in advance), students also tap for unrelated reasons: Simple raised 2.7 false alerts a lecture, Adaptive 0.54, just over my 0.5 target. Simple's noisy catch rate is inflated by stray taps landing in hard topics. I chose fewer interruptions: a teacher who gets false alarms stops looking. [Full results and limits](https://github.com/kuheli7/huh/blob/main/docs/evaluation-results.md)

## What I'd test next

First, one-to-one: 5 students and 1 teacher, 6 to 8 minutes each, from a two-page script (the short version of the [15-minute session](https://github.com/kuheli7/huh/blob/main/docs/user-study.md)). I teach the marks-table example without pointing at the button and watch whether a student who feels lost taps without a reminder, and whether they can say who sees it.

Then four weeks in two sections of one course, swapping which weeks use Huh. Every topic is taught once with it and once without, so a hard week can't pass for an effect. The main measure: seven days after each topic, both sections answer the same new application questions, and I compare first-try scores topic by topic. Students may keep revising saved moments after their section switches off, so I count those reopenings and report them. Other targets, written down with the teacher before the start:

- 9 in 10 students signal without help, in under 5 seconds
- 9 in 10 say correctly who can see their tap
- the teacher acts on 7 in 10 alerts that call for it
- 3 in 10 students reopen a saved moment before the exam
- fewer than 0.5 needless alerts a lecture

If fewer than 4 in 10 students who felt lost ever tap, I stop and rethink. [Hard questions, answered](https://github.com/kuheli7/huh/blob/main/docs/questions.md)
