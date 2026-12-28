# Huh

[Try the demo](https://kuheli7.github.io/huh/#/demo?code=DB4K) · [A quiet class, where a classmate writes the question](https://kuheli7.github.io/huh/#/demo?code=CALM) · [View the code](https://github.com/kuheli7/huh)

**Try it first:** open [the demo](https://kuheli7.github.io/huh/#/demo?code=DB4K), press **Join class** and wait 15 seconds. The teacher's count climbs to 7 of 32 and the lecture pauses for you. Press **I'm lost**: it becomes 8, enough for the alert.

I'm lost in a lecture. I want to raise my hand, but I can't. By the exam I've forgotten where I got stuck.

Huh is one quiet button for that moment. I tap, and the teacher sees how many of us are lost, never who. After class, a classmate who didn't tap there explains it and can suggest a practice question. Once the teacher verifies that question, it comes back to me weeks later, while I revise. And if I'm the only one lost, no alert goes off, but my moment is still saved and a classmate can still explain it.

## Where I lose the thread

I get lost in lectures and don't ask. A concept often clicks only when someone explains it a different way.

One missed example makes the next explanation harder to follow. In databases, second normal form is about partial dependency, and third normal form starts from second. Miss that one example and the next topic sits on a gap. Three weeks later I know I'm weak at normalisation, but not where it started. That's my experience. I don't know how common it is, so it's an assumption the pilot has to test.

The demo tells that story with made-up data. At 10:23, the lecture is on a table of marks keyed by roll number and subject. The teacher says the student's name depends on only part of that key. I need both columns to find my marks. Why would I need just one to find my name?

## The tap that tips the count

Seven classmates in this simulated room of 32 have tapped in the last two minutes. I tap **I'm lost**, and eight is enough for the alert. I add why: **The example**.

The teacher sees counts and reasons, never names, and a hint from the most common reason: *try a different example*. They tap **Going over it again**. A minute later, the students who tapped in the last few minutes see **Better now?**, and the teacher sees how many say they're still lost.

If I don't want to signal at all, **Save it just for me** keeps the moment out of every number the teacher sees.

## The question I come back to

After class, *Partial dependency* is waiting in **My moments**, with a classmate's explanation:

> If the key is (roll no, subject), student name only needs roll no.

The same classmate suggested a practice question and added a picture of a marks table. The teacher presses **Verify both**, and the picture appears on my phone. The teacher's page also shows why the topic lost people, counted without names: *The example* 7, *Too fast* 4. The tip for next time: try a different example.

Three weeks later my classmate's question comes first, and the explanation stays closed until I try or ask to see it. An order_items table is keyed by (order_id, product_id). Which column depends on only part of the key? I pick *quantity*. Wrong: quantity needs both. *product_name* needs only product_id. I try again and get it, but only my first try counts for the teacher. In a live class, only a question the teacher wrote can explain each option. A classmate's question shows the right answer and the best explanation.

## When I'm the only one lost

Then there's no alert, and that's where a classmate matters most. In the [quiet class](https://kuheli7.github.io/huh/#/demo?code=CALM), one student taps on *Median*. After class a classmate explains it: line the numbers up, cross one off each end until one or two are left, and average the two. I can read it straight away. Their question comes back to me once the teacher verifies it: *Four buses arrive 8, 2, 20 and 4 minutes late. What is the median delay?* If nobody explains a topic, the teacher sees it in a list and can answer it. And if nobody answers at all, the moment still comes back to me as a prompt: in one line, what was this about?

## My first live class

I taught four friends the three doors puzzle, for 15 minutes. Each of them joined on their own device, and nobody was told to tap. I set the alert to 3 students.

- **The alert went off in both topics.** First 3 of 4 got lost on the rules, then all 4 on why switching wins.
- **Both times, I stopped and explained it again.** The count was back to 0 within three minutes. Then one or two tapped again. A count of 0 doesn't prove they understood. They may just have stopped tapping.
- **I forgot to press "Going over it again"**, so nobody was asked "Better now?". When you're busy teaching, even one button is easy to forget.
- **Nobody wrote an explanation.** They said mine had already answered them. And all four got lost on the second topic, so Huh had no classmate left to ask. When everyone is lost, the teacher has to answer.
- **They found their saved moments**, and said Huh was useful and nice, but they didn't explore many of the features.

Four friends and one puzzle aren't a classroom, and friends can be kind. But it was the first time real taps made me stop and explain something again.

## What's new here

The button isn't new, and neither are questions written by students. What I haven't found is the path between them: my tap becomes a classmate's explanation instead of an AI's, then a question the teacher has verified, then practice weeks later, with no slides or recording needed. The closest project I found, [I'm Lost](https://devpost.com/software/i-m-so-confused), adds an AI explanation and a practice question to each marked slide. Whether classmates will explain often enough is my biggest open question.

Confusion buttons already exist in Rain Classroom, [Wooclap](https://docs.wooclap.com/en/articles/1268262-what-s-the-i-am-confused-button), [Understoodit](https://techcrunch.com/2012/05/02/understoodit-lets-students-voice-their-confusion-without-having-to-raise-their-hands/amp/), UMass Lowell's [Comprehension Clicker](https://www.uml.edu/News/stories/2026/comprehension-clicker.aspx) and Echo360's [Confusion Flag](https://support.echo360.com/hc/en-us/articles/11077695519885), whose [mobile app](https://support.echo360.com/hc/en-us/articles/11062577212685-EchoVideo-Using-Bookmarks-and-Confusion-Flags-in-the-Mobile-App) also saves the flag to the student's notes. In [PeerWise](https://peerwise.cs.auckland.ac.nz/docs/instructors/), students write questions with explanations for each other. [Tune In](https://devpost.com/software/tune-in-4nqw3h) and [EduPulse](https://devpost.com/software/edupulse-real-time-confusion-detection-ai-remediation) are hackathon projects close to this one. [Sources](https://github.com/kuheli7/huh/blob/main/docs/research.md)

## Why it matters

In a survey of 417 undergraduates in large science classes at a US university, 47.7% said they never ask a question in class. Among those who rarely or never ask, 62% said worry about being judged puts them off ([Nadile et al., 2021](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0243731)).

Some won't signal even anonymously. In Rain Classroom, used in Chinese universities, staff and instructors told researchers that many students bookmark confusing slides privately instead of pressing "I don't understand" ([Chen and Kizilcec, 2020](https://rene.kizilcec.com/wp-content/uploads/2020/06/chen2020confusion.pdf)). That is why a tap in Huh can stay private.

A clear lecture can hide the gap as well. Students who watched a smooth video lecture felt they'd learned more than those who watched a halting one, but there was no significant difference in how much they learned ([Carpenter et al., 2013](https://doi.org/10.3758/s13423-013-0442-z)). So Huh saves the moment while I still feel lost, instead of asking me later.

It starts before college too. In a study of 1,092 sixth-graders, some avoided asking for help they needed, often so they wouldn't look weak at maths ([Turner et al., 2002](https://doi.org/10.1037/0022-0663.94.1.88)).

So Huh isn't built for one country or one syllabus. A teacher types in their own topics, and students join in a browser with a code. The demo is a college lecture because that's the room I know. A school could use the same button if it allows phones or laptops in class, but I'd check consent and privacy rules for younger students first.

A moment comes back as a question because a week after studying, students who had been tested remembered 61% of a passage, against 40% for those who reread it ([Roediger and Karpicke, 2006](https://source.washu.edu/2006/03/repeated-testtaking-better-for-retention-than-repeated-studying-research-shows/)). The best gap grows with how long you need to remember ([Cepeda et al., 2006](https://www.yorku.ca/ncepeda/publications/CPVWR2006.html)), so a moment returns 3 days after the lecture, 3 weeks after, and 2 days before the exam, as far as the exam date allows. If I say it's still fuzzy, it's back in 2 days, or sooner if the exam is close.

## How I built it

React and TypeScript. One pure function handles everything a class shares, so the demo in your browser and the live WebSocket server run the same code. The demo classes live in one browser. A class you start yourself runs on a small live server, so phones and laptops can join with a code or by scanning a QR code, and the teacher can open their view on their own phone with a private key. On my iPhone over mobile data, my tap showed up on the laptop, and the moment was still there after I closed Huh and opened it again. I haven't tried it in a real classroom. With 180 [scripted students](https://github.com/kuheli7/huh/blob/main/scripts/load.mjs) all tapping within 3 seconds, an earlier version kept the last one waiting up to 12 seconds, though I didn't keep that output. Now the server combines taps, so a class gets at most five updates a second, and the slowest took 0.6 seconds ([raw output](https://github.com/kuheli7/huh/blob/main/docs/load-test.md)).

There's no login. Each browser keeps a random ID, and from the first tap a student's phone keeps its own copy of their moments, so practice still works after the server forgets the class. It will: classes live in memory, and a restart clears them. Safari can clear that copy after seven days of use without a visit to Huh, so a calendar reminder can carry the moment inside its link and bring the question back even on a wiped browser. The limits: a new phone starts empty, and without teacher accounts, a class the server has forgotten can't be reopened. Huh can also be added to a phone's home screen.

Classmates in the demo are synthetic and labelled. I used AI coding tools to help build and test Huh, and AI tools for the felt artwork and the video's synthetic voice.

A tap carries a random ID, never a name, and a count of 1 or 2 lost students reads **A few**. That makes Huh name-free, not anonymous: in a small room, timing or wording can still give someone away. In the demo classes, photos and voice notes reach classmates only after the teacher verifies them. Live classes take text only for now.

There's a one-page [teacher guide](https://github.com/kuheli7/huh/blob/main/docs/teacher-guide.md). Before class the teacher enters the topics and the exam date. Huh doesn't listen to the lecture: a tap's topic comes from that plan, which the teacher can correct with **Next topic** or **Still on this**. It can still be wrong, so **Not this?** on my phone moves my tap to another topic, or saves it as a question someone asked. During class they glance at the count, or turn on a notification for when the alert fires behind their slides. Explanations reach students without waiting for the teacher, so verifying them is optional, and so is writing questions.

## How often the alert worked

In 11,520 simulated lectures, the alert caught **37%** of the planted hard topics, and 25% at the demo's 32 students. A stricter test I added afterwards asks whether it fires within 3 minutes, which I assumed is soon enough to go back: 27.5% overall, 15% at 32.

Most misses come from too few taps: 84% of missed topics never had four students tap within two minutes. That is why every student keeps their own moment, alert or not.

A teacher can lower the alert to 3 students. In a check I added afterwards, for classes of 32, that raised the topics caught from 25% to 49%, for about one more false alert every 12 lectures. In noisy rooms it was a bad trade: 2.7 false alerts a lecture. So it's the teacher's choice, not the default.

| Rule | Hard topics caught | False alerts per lecture | Caught, noisy rooms | False alerts, noisy rooms |
| --- | ---: | ---: | ---: | ---: |
| Adaptive (Huh) | 36.8% | 0.021 | 25.6% | 0.54 |
| Simple | 38.7% | 0.023 | 84.4% | 2.67 |
| Fixed 20% | 2.6% | 0.001 | 2.4% | 0.01 |

*Simple* fires at four students and 5% of the room. *Adaptive* also needs four times the class's usual level. *Fixed 20%* waits for a fifth of the room. In quiet rooms the first two do about the same. In a noisy test I added later, where students also tap for unrelated reasons, Simple raised five times as many false alerts, and its catch rate is inflated by stray taps. Huh's rule still missed the target I'd set: 0.54 false alerts a lecture, against 0.5. I chose fewer interruptions, on an untested guess that a teacher who gets false alarms stops looking. [Full results and limits](https://github.com/kuheli7/huh/blob/main/docs/evaluation-results.md)

None of this shows that anyone learns more. I haven't tested whether students come back to these questions, or remember more because of them. And the classmates in the demo are scripted to explain. Real ones might not bother without a reward.

## What two friends told me

Two friends tried the demo and answered my questions. Both could say what it does, and both knew the teacher can't see who tapped. When they get lost in class, both turn to YouTube.

- One doesn't always ask the teacher "because I feel shy or don't want to disturb the class", and would use Huh "because I can ask for help without others knowing it's me."
- The other said it depends on the teacher: "if the professor was kind i probably would have pressed the button". And with a strict one, would they save the moment without telling the teacher? "Yeah probably". Hiding a name isn't enough if a student doesn't trust the teacher.
- One pointed out that whoever runs the server could still see the data. That's right: they could see the random IDs and anything a student sends. Private notes never leave the phone.
- Both found parts of it confusing. One couldn't tell what happens after a tap, or whether a student or the teacher wrote an explanation, so the app now says both. The other said "All of the screens together I think confused me" and asked for a little documentation, so there's now a teacher guide. The demo shows the phone and the teacher's laptop side by side. A real student only sees the phone.

Two friends aren't a test, and friends can be kinder than strangers.

## What I'd test next

First, one-to-one: 5 students and 1 teacher, 6 to 8 minutes each, from a two-page script (the short version of the [15-minute session](https://github.com/kuheli7/huh/blob/main/docs/user-study.md)). I teach the marks-table example without pointing at the button and watch whether a student who feels lost taps, and whether they can say who sees it.

Then four weeks in two sections of one course, swapping which weeks use Huh, so every topic is taught once with it and once without. A coin toss decides which section starts, and a short test first shows how the sections differ. The main measure: seven days after each topic, both sections answer the same two new application questions, and I compare first-try scores topic by topic. After three weeks they get two different ones, because answering the first pair is practice in itself. I'd call 10 percentage points higher worth continuing, and I'd report everyone who started, including those who skip the later questions. The [pilot plan](https://github.com/kuheli7/huh/blob/main/docs/pilot-plan.md) says who marks the answers, what happens to missing ones, and how a paper slip finds the students who were lost but never tapped. Other targets, written down with the teacher before the start:

- 9 in 10 students signal without help, within 5 seconds of being asked
- 9 in 10 say correctly who can see their tap
- the teacher acts on 7 in 10 alerts that call for it
- 3 in 10 students who saved a moment reopen it before the exam
- at least half of the topics that set off an alert get a classmate's explanation before the next class
- at least half of explained topics get a classmate's question the teacher verifies

If fewer than 4 in 10 students who say they were lost tapped, I stop and rethink.

**Next idea: help from last year's class.** In my live class, all four friends got lost on the same topic, so nobody was left to explain it. Next, I'd let one class's best explanations reach the next class that gets lost in the same place. This isn't built yet.

Ideas for later, none of them built. [What's next](https://kuheli7.github.io/huh/#/next) shows the first two on one page with the other plans:

- **What made it click?** When a student who was lost finally gets it, they can write one line about what helped, for classmates who are still stuck.
- **Credit for helping.** A student who explains can choose to add a name or roll number that only the teacher sees. Only explanations that were verified, or that helped at least 3 classmates, would count, and the teacher decides what they're worth. Names would stay separate from taps. This needs teacher accounts and a database.
- **The words before an alert,** kept as text beside the moment, with the teacher's permission. It would miss anything drawn on the board and could pick up students' voices.

[Hard questions, answered](https://github.com/kuheli7/huh/blob/main/docs/questions.md)
