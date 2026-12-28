# Load test

180 scripted students join one class and all tap within three seconds. Every student is synthetic. The script makes its own class, so no other class on the server is touched.

```
npm run load -- 180 wss://huh-live.onrender.com
```

Output on 29 December 2026, 1:01 AM IST, against the hosted free server:

```
180 students tapped within 3 s. Refused: 0. The teacher's count: 180.
Confirmed: median 331 ms, 95% within 521 ms, slowest 619 ms.
```

An earlier version rebuilt every screen for every tap. On that one the slowest tap took up to 12 seconds, measured the same way on 28 December. I didn't keep its output.

**Limits.** All 180 connections came from one computer on one network, not from 180 phones on campus Wi-Fi.
