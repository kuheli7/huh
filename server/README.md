## Run locally

1. Run `npm run server` from the project root. The default address is `ws://localhost:8787`.
2. Set `PORT` in both terminals to use a different port.
3. In another terminal, run `npm run bots` for 30 demo students in DB4K for 10 seconds.
4. Try `npm run bots -- --students 12 --code LAB7 --seconds 20` to change the run and see median and p95 round trips.
5. Run `npm run load -- 180` to make a class of 180 scripted students who all tap within three seconds. It prints how long each tap took to be confirmed. Add a server address to test another server.
6. Press Ctrl+C to stop the server. Built-in demos allow any teacher on a local server. Use a trusted network.

## Host a test class

1. Use [render.yaml](../render.yaml) as a Render Blueprint or make a Free Node web service at the repository root. Set `NODE_VERSION=22`. Build with `npm ci --omit=dev`, start with `npm run start:server`, and use `/` for health checks. Render supplies `PORT`. A browser request to the service root should return `Huh server`.
2. Set `HUH_HOSTED=1` and `HUH_ORIGINS=https://kuheli7.github.io`. For another site, use its origin including the scheme and any port, without a path or trailing slash. Separate multiple origins with commas. Omitting this setting allows all origins for local tests.
3. In the GitHub repository, under Settings, Secrets and variables, Actions, Variables, set `VITE_LIVE_SERVER` to `wss://<your-service>.onrender.com` using the actual Render hostname. Run **Test and deploy** on main to rebuild Pages. The URL is public. An explicit `?server=...` overrides it for testing.
4. Create a lecture with phone access on. Students enter the code at the usual site. Use **Open on my phone** away from the projector. Enter the code and teacher key at the address shown, or copy the private link. Anyone with that key can run the class.

Every new server class needs an eight-character teacher key. The browser remembers it in local storage. The link carries it in the fragment, which the app clears. The server checks the key on teacher watches and commands and keeps only its hash in memory. There is no account recovery. Students use random IDs. Keep identifying information out of explanations. Live explanations are text only because files stay in the sender’s IndexedDB.

Hosted mode blocks all built-in demos and holds up to 200 classes. A class expires 24 hours after its last accepted command or watch. [Render Free](https://render.com/docs/free) sleeps after 15 minutes without incoming traffic and can take about a minute to wake. Sleep, restarts and deployments can erase every class earlier. Use one instance for test classes only.

From their first tap, each student receives a personal copy alongside their view. Undoing the only tap removes it. It contains lecture dates and tapped topics, their taps including private ones, visible explanations without author IDs or votes, eligible questions with answers and reasons, and their reviews and attempts. Connected phones receive updates, including verification and removal of hidden explanations. Teachers never receive these copies.

The browser keeps up to 40 classes in local storage by code and lecture date. If the server loses a room or cannot be reached, the site uses the last copy it received and saves new practice only on that phone. A phone that never comes back after class keeps the moments but not the explanations written later. Another browser has no copy, and clearing site data erases it.
