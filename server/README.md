1. Run `npm run server` from the project root. The default address is `ws://localhost:8787`.
2. Set `PORT` in both terminals to use a different port.
3. In another terminal, run `npm run bots` for 30 demo students in DB4K for 10 seconds.
4. Try `npm run bots -- --students 12 --code LAB7 --seconds 20` to change the run and see median and p95 round trips.
5. Press Ctrl+C to stop the server. Rooms live in memory and roles are self-declared, so use a trusted demo network.

The WebSocket server accepts only attachment metadata. Files stay in IndexedDB in the same browser profile, shared by the demo frames. Only the author and teacher see pending attachments. Correct releases them to classmates and Hide removes them from all views.

For a real deployment, upload to object storage through signed URLs, scan for viruses, and issue signed read URLs only after checking access. Require the teacher’s check before sharing with classmates.
