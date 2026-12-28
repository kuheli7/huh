# Hard questions, answered

Short answers, with what is shown and what is still untested.

**Why not just use Echo360 or Rain Classroom?**
Both need their own slides or lecture capture. Echo360's mobile app does save a confusion flag to the student's notes ([support page](https://support.echo360.com/hc/en-us/articles/11062577212685-EchoVideo-Using-Bookmarks-and-Confusion-Flags-in-the-Mobile-App)), but as a spot in a recording to rewatch. Huh works live from any phone browser, the teacher sees only a count, and the moment comes back weeks later as a question about a new example, with a classmate's explanation the teacher has verified. In Rain Classroom, interviews found many students bookmark confusing slides instead of telling the teacher ([Chen and Kizilcec, 2020](https://rene.kizilcec.com/wp-content/uploads/2020/06/chen2020confusion.pdf)), so Huh treats the private moment as a main job, not an extra.

**What if a student doesn't want to signal at all?**
Choose **Save it just for me** instead of the button. The moment stays private and is left out of every count, alert, explanation request and practice total.

**What if only one student is confused?**
No alert, by design, but the moment is saved and returns like any other. After class a classmate is still asked to explain that topic, and the teacher sees it under "Explained without an alert". See the [quiet class demo](https://kuheli7.github.io/huh/#/demo?code=CALM).

**Why does the alert miss so many hard topics?**
In simulation it caught 37% overall and 25% in a class of 32. 84% of misses never had four students tap within two minutes; where four did, it caught 78%. A lower bar would interrupt lectures with false alarms. Untested: how many real students tap.

**How do you know students learned more?**
I don't yet. The simulation tests the alert, not learning. The plan is a one-to-one check (5 students, 1 teacher), then four weeks in two sections with Huh weeks swapped, comparing first tries on new application questions topic by topic.

**How do you stop spam?**
One counted tap per student per two-minute window, undo within five minutes, and an alert needs at least 4 students, 5% of the room and four times the class's usual level. Remaining risk: without accounts, one person with several browsers counts as several students. A real deployment would join through the course's login.

**How anonymous is it?**
Name-free, not anonymous. Taps carry a random ID kept on the phone. The teacher sees counts, reasons and explanations without IDs, and any count under 3 reads "A few". In a small room, timing or wording can still identify someone, and a voice note can. That is why attachments reach classmates only after the teacher's check.

**What if the teacher ignores the alert?**
Nothing is lost for the student: the moment is saved either way.

**What if the phone loses its saved moments?**
The class server keeps nothing after a restart, so each phone keeps its own copy. Browsers can lose that too: Safari deletes a site's data after seven days of use without a visit ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). So **Add to calendar** puts the moment inside the reminder's link, and opening it brings the question back, even in a browser with nothing saved. The part of the link that holds it is not sent to a server, but anyone who can see the calendar event can open it. It has no student ID in it. A student who neither returns nor adds the reminder can still lose the moment.

**Can it handle a full lecture hall?**
I tested the hosted free server with 180 scripted students tapping within three seconds (`npm run load`, [raw output](load-test.md)). Every tap was recorded, half were confirmed within 0.35 seconds and the slowest took 0.6. My first version took up to 12 seconds, because it rebuilt every screen for every tap; now taps are combined, at most five updates a second for a class. That was one computer on one connection, not 180 phones on campus Wi-Fi. After 15 quiet minutes the free server sleeps, and the two wake-ups I timed took 14 and 16 seconds.

**What if a classmate's explanation is wrong?**
Every explanation appears straight away, marked "Not verified yet". The teacher can verify good ones, which then show first with a "Verified by your teacher" mark, and can hide any. None of this is required. Photos, files, voice notes and suggested questions do wait for the teacher, because a wrong question teaches the wrong thing.

**Why would a classmate bother to explain?**
I don't know yet that they will. In my first live class, with four friends, nobody did: they said my own explanation had already answered them. Huh asks for one line, only from someone who followed that part, and shows them how many classmates it helped. Research suggests explaining helps the explainer a little, and less in writing ([Lachner et al., 2021](https://doi.org/10.31234/osf.io/8hjcx)), so I don't count on that. If too few people write one, the next step is optional credit that only the teacher sees. Until then, the teacher can answer any topic nobody explained.

**Who writes the practice questions?**
The teacher, optionally, per topic in the setup form. Where the teacher wrote none, a classmate who explains the topic can suggest one, and it counts only after the teacher verifies it. With neither, the topic comes back as a recall prompt: in one line, what was this about?

**What if the lecture doesn't follow the planned topics?**
The teacher taps "Next topic" to move on early. A tap keeps the topic it was made in, even if the teacher moves on in the same minute.

**Does it work in a class of 12?**
The alert almost never fires there (1.5% in simulation), and that protects privacy in a room where everyone knows each other. The student's own moment works the same.

**Why would a teacher adopt another tool?**
The required work is starting the lecture and glancing at a number. Everything else is optional. The pilot measures setup time and whether the alert distracts, and stops if teachers don't act on it.

**What if no classmate explains it?**
After class the teacher sees "Nobody has explained these yet", including topics only one or two students tapped, and can send an answer. The student finds it in My moments, marked "From your teacher".

**Will the teacher notice an alert while presenting?**
They can turn on **Notifications** or **Sound** on the live screen. The laptop or an Android phone then shows "8 of 32 lost" while the Huh page is behind the slides. Sound starts off, because the laptop may be playing through the room's speakers. The page has to stay open: with it closed, nothing arrives. In a class the teacher starts on the live site, **Open on my phone** gives them the same screen on their own phone, with a private key. They can scan it as a QR code, which stays hidden until they press **Show QR**. The demo classes stay inside one browser. Tested in Chrome on a laptop so far, not on a phone. iPhones only allow this for sites added to the home screen. Huh can be added there, but I haven't tested its notifications on an iPhone. One student's tap never sends a notification, because in a small room that could give them away.

**Is this only for one country, or only for colleges?**
No. The studies behind it come from US and Chinese universities and from sixth-grade maths classes. Teachers type their own topics, and students only need a browser and a code. The buttons are in English for now. Schools would also need to allow devices in class and check consent rules for younger students.

**What does the class see on the projector?**
With the projector as a second screen, Huh stays on the laptop. If the projector mirrors the laptop, the class sees whatever is on it, notifications included, so keep Huh behind the slides and leave notifications off. A web page can't hide itself from a mirrored projector. The private option is **Open on my phone**: the class only ever sees the slides.

**Can the teacher choose when the alert fires?**
Yes. Huh suggests a number for the class and keeps adjusting it to the usual level. The teacher can leave it or set their own with − and +, never below 3. A change counts from that minute on, so earlier alerts stay as they were. The simulation results cover the suggested limit only.
