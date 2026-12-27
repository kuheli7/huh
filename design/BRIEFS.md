# Huh: three look-and-feel drafts

Huh (working name) is a silent "I'm lost" button for college lectures. A student taps it the moment they get lost. The teacher sees, live and anonymously, how many students are lost and during which topic. After class, students who weren't lost at that moment explain it in one or two lines. Each student keeps a list of their lost moments with those explanations, and the app brings them back later to check they make sense now.

Audience: college students in India (phone, in a lecture hall) and their teachers (laptop at the front of the room).

Each draft shows the same five screens with the same words, so the drafts differ only in look. Use the copy below exactly. Don't add features, screens or extra copy.

## Hard rules for every draft

- One self-contained file: `design/drafts/<folder>/index.html`. CSS inside a `<style>` tag. Google Fonts `<link>` is allowed. No frameworks, no external images, no build step. Draw everything with HTML, CSS or inline SVG. A few lines of plain JS are allowed only to make the "I'm lost" button toggle to its tapped state.
- True sizes: each phone screen is 390 px wide and 844 px tall; the teacher screen is 1280 px wide and about 800 px tall. Lay them out on one board page: a short header, the teacher screen, then the four phone screens in a row (wrapping is fine). A light, plain device outline is fine; no realistic phone mockups.
- Header of the board: the direction's name and its two-line idea (given below). Footer of the board: "Sample class, made-up data."
- Anonymity is the product's promise: never show names, faces, seats or anything that could identify who tapped.
- Accessibility: WCAG AA contrast, real `<button>` elements, visible keyboard focus, `prefers-reduced-motion` respected.
- Avoid these tells: all-caps labels, small labels above headings, text joined with middle dots, arrows appended to button text, emoji, gradient washes, identical rounded cards with the same soft grey shadow, monospace for small labels.
- Only create your own folder's file. Don't touch anything else in the repo, don't run git, don't install packages.

## The five screens and their copy

### Screen 1: phone, in class, before tapping

- Course line: **DBMS, Room 402**
- Topic line: **Now: Partial dependency**
- Time: **10:23**
- The main button, big and central: **I'm lost**
- Under it: **No one sees it's you, not even your teacher.**

### Screen 2: phone, in class, just after tapping

- Same course and topic lines as screen 1.
- Confirmation: **Marked at 10:23**
- Under it: **We'll bring this back after class.**
- Optional reason, one tap, as four choices: **Too fast** · **The example** · **A word I didn't know** · **Lost the thread** (the dots here only separate the four choices; don't print them)
- Small text button: **Undo**

### Screen 3: teacher's laptop, live, at 10:24

- Title: **DBMS: Normalisation**
- Sub-line: **Room 402, 10:00 to 10:50. 32 students joined.**
- The alert, the most prominent element: **9 of 32 lost in the last 2 minutes**
  - **Topic on screen: Partial dependency**
  - **Try another example before moving on.**
- Chart: lost students per minute from 10:00 to 10:50, with a "now" marker at 10:24 and nothing after it. Topic bands along the time axis:
  - Why normalise 10:00–10:08
  - Functional dependencies 10:08–10:16
  - 1NF 10:16–10:20
  - Partial dependency and 2NF 10:20–10:30
  - Transitive dependency and 3NF 10:30–10:42
  - BCNF 10:42–10:48
  - Recap 10:48–10:50
- Lost students per minute, 10:00 to 10:24 (25 values): `0 0 1 0 0 0 1 0 0 1 2 1 3 2 1 0 0 1 0 1 1 3 5 7 4`
- Side panel, title **Reasons given**: The example 4, Too fast 3, A word I didn't know 1, No reason 1
- Footer note: **Counts only. Huh never shows who tapped.**

### Screen 4: phone, after class, for a student who wasn't lost at 10:23

- Heading: **9 classmates got lost at 10:23, during Partial dependency.**
- **You weren't. Can you explain it in one or two lines, your own way?**
- What was on the teacher's slide, shown as a quote: **A non-key column depends on only part of a composite key.**
- A text box with a half-typed answer: **If the key is (roll no, subject), student name only needs roll no. That's**
- Primary button: **Send explanation**
- Under it: **Shared without your name.**
- Text button: **Skip**

### Screen 5: phone, my lost moments

- Title: **My lost moments**
- Item 1, open:
  - **Partial dependency**
  - **Today, 10:23, DBMS**
  - **3 classmate explanations**, showing two of them:
    - "If the key is (roll no, subject), student name only needs roll no. Half the key is enough, so it's a partial dependency. 2NF moves it to its own table." **Helped 12**
    - "Think of a two-person key. If a column belongs to only one of them, it doesn't belong in the shared table." **Helped 7**
  - Button: **This helped**
- Item 2, a return check:
  - **Deadlock conditions**
  - **3 weeks ago, Operating Systems**
  - **Does it make sense now?** with two buttons: **Yes, I get it** and **Still fuzzy**
- Item 3, closed:
  - **Transitive dependency**
  - **Today, 10:34, DBMS**
  - **Waiting for explanations**
- Bottom line: **DBMS exam on 14 Jan. 2 moments still fuzzy.**

Screen 2 and screen 1 can be one phone if your toggle shows both states, but the board must still show both states at once for comparison (so render two phones).

## Direction A: Margin

Folder: `design/drafts/a-margin/`

Idea for the board header: **A "?" in the margin of your notes.** Students already scribble a question mark next to the line they didn't get. Huh is that mark, made silently and counted.

- Material: a ruled notebook page. Faint blue horizontal rules, a red vertical margin line near the left edge. Text sits on the rules (line height equals rule spacing, 28 px).
- Colours: paper `#FCFCF8`, rule blue `#CFDDF0`, margin red `#D9363E`, ballpoint blue `#1C3FAA`, graphite `#2B2F36`, pencil grey `#6E7580` (use for secondary text only where contrast passes).
- Type: Instrument Sans for all interface text. Kalam (a handwriting face from the Indian Type Foundry) only for the "?" marks and for classmate explanations, as if handwritten.
- The "I'm lost" button: a large hand-drawn question mark in margin red, inside an inked circle. Tapped state: a small "?" appears in the margin at the 10:23 line.
- Teacher view: the lecture as a ruled page running down the screen, one rule per minute, topics written on their lines, and the lost counts as clusters of "?" marks in the margin, so the 10:21–10:24 cluster is unmistakable. The alert sits like a red-ink note at the top.
- Spend boldness on the margin line and the "?" marks. Everything else stays quiet.

## Direction B: Blackboard

Folder: `design/drafts/b-blackboard/`

Idea for the board header: **The class board, keeping count.** Teachers already tally on the board. Here the board tallies where the room got lost.

- Material: a green classroom blackboard with a slightly uneven chalk texture (SVG turbulence filter on strokes only, never on text), and a thin wooden chalk ledge along the bottom of the teacher screen.
- Colours: board `#233B30`, board panel `#2E4A3D`, chalk white `#EEEDE6`, chalk dust `#A9BAAF` (secondary text), chalk yellow `#F2D06B` (lost), chalk pink `#F2A6B3` (classmate explanations).
- Type: Atkinson Hyperlegible (made for legibility) for all text. Chalkiness comes from drawn strokes, not from a chalk font.
- The "I'm lost" button: a big circle drawn in yellow chalk, slightly imperfect. Tapped state: one yellow tally mark is added beside the time.
- Teacher view: lost students per minute drawn as chalk tally marks (groups of five with the diagonal stroke) in a column per minute, topics chalked as underlined headings above their minutes. The alert is boxed in yellow chalk.
- Spend boldness on the tally marks. Everything else stays quiet.

## Direction C: Pixel classroom

Folder: `design/drafts/c-pixel/`

Idea for the board header: **Little question marks over a little room.** A pixel-art classroom where a "?" bubble pops up each time someone gets lost.

- Material: 16-bit pixel art. Hard 4 px borders, no rounded corners, solid offset shadows (4 px, no blur), `image-rendering: pixelated` for any drawn sprites.
- Colours (from the Sweetie 16 palette by GrafxKid, credit it in the board footer): ink `#1A1C2C`, white `#F4F4F4`, deep blue `#29366F`, sky `#41A6F6`, yellow `#FFCD75` (lost), green `#38B764` (helped), red `#B13E53` (alert).
- Type: Pixelify Sans for headings and button labels only. Atkinson Hyperlegible for every sentence and explanation, so it stays readable.
- The "I'm lost" button: a chunky pixel button with a pixel "?" sprite. Tapped state: the "?" pops up above it in a speech bubble.
- Teacher view: a pixel scene of a crowd of 32 identical pixel heads (not a seating plan, no names), with yellow "?" bubbles over 9 of them, and a note: **The heads don't match seats or people. They only show how many.** Below it, a pixel bar chart of lost students per minute.
- Spend boldness on the pixel scene. Keep the chart and text panels plain.
