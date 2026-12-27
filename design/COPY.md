# Huh: copy, cut to the minimum

The single source for every word in the app and the mockups. The look follows `ui-ref/huh-fuzzy-question-button.png`.

## Landing, first screen
- Nav: huh? · How it works · For teachers
- Headline: Wait, what was that?
- Line: Tap once when you're lost. Your name stays private.
- Buttons: Join a class / Start a lecture

## Landing, how it works
- Heading: How it works
- Tap when lost (phone with the red bell button)
- A classmate explains (card: "Half the key is enough, so it's a partial dependency." Helped 12)
- It comes back before exams (card: Partial dependency. Makes sense now? Yes / Still fuzzy)

## Landing, for teachers
- Heading: See when your class gets lost
- Line: Counts, never names.
- Button: Start a lecture

## Student: join
- Join a class
- Code boxes: D B 4 K
- Button: Join

## Student: in class
- DBMS, Room 402
- Partial dependency (with a small live dot)
- Bell button: I'm lost
- Line: No one sees it's you.

## Student: after tapping
- Marked at 10:23
- We'll bring it back.
- Question: What lost you?
- Choices: Too fast / The example / New word / Lost track
- Undo

## Student: explain it (after class, for someone who wasn't lost)
- Heading: 9 got lost here
- Slide quote: A non-key column depends on only part of a composite key.
- Line: Explain it in a line?
- Text box: If the key is (roll no, subject), student name only needs roll no.
- Button: Send
- Small: Anonymous

## Student: my lost moments
- Heading: My lost moments
- Partial dependency, Today 10:23. Explanation: "Half the key is enough, so it's a partial dependency." Helped 12. Button: This helped
- Transitive dependency, Today 10:34. No explanations yet

## Student: before the exam
- Heading: Makes sense now?
- Card: Partial dependency, 3 weeks ago
- Buttons: Yes / Still fuzzy
- Footer: Exam on 14 Jan. 2 still fuzzy.

## Teacher: live
- Title: DBMS: Normalisation
- Sub: 32 joined
- Alert: 9 of 32 lost in the last 2 min
- Topic: Partial dependency
- Hint: Try another example.
- Chart: lost per minute, 10:00 to 10:24, topic names under the time axis
- Reasons: The example 4 / Too fast 3 / New word 1 / No reason 1
- Small: Counts only

## Teacher: after class
- Heading: Revisit next class
- Partial dependency: 9 of 32, 10:21, 3 explanations
- BCNF: 6 of 32, 10:44, 2 explanations
- Transitive dependency: 4 of 32, 10:34, 1 explanation
- Button: Share recap
