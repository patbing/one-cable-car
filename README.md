# One Cable Car

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

**Play:** https://patbing.github.io/one-cable-car/

![A live day: the bakery was full, so Quirin missed his loaf](screenshot.png)

One Cable Car is a small mountain-village timetable game. You write one rule, eight residents plan six hours around it, and one red cable car carries four people each way between Upper and Lower. The model writes what residents choose and say; the code in `js/engine.js` moves them, counts what happens, and writes the day's event sentences from those counts. There is no score and no correct ending.

## Rules

- **Village:** Upper has four houses (3 each), the Observatory (4), and the Herb Garden (4). Lower has four houses (3 each), the Bakery (3), the School (6), and the Clinic (2). Each house fits its owner and up to two guests, so residents may visit each other.
- **Hours:** 7:00, 9:00, 11:00, 13:00, 16:00, 19:00. A plan is six place ids. 7:00 is always the resident's home.
- **Cable car:** between each pair of hours it makes one round trip and seats 4 people up and 4 people down. People who cannot board stay where they were.
- **Full places:** moves are applied one at a time in that same order. A move only happens if the destination still has room. Otherwise the person turns back at the door and stays where they were.
- **Order:** people line up in resident-list order, rotated by the day number (`day % 8`). Same plans and same day always give the same result.
- **Counts:** wishes met, left at the station (could not board), turned away at a full door, empty shared-place hour-slots, residents who met nobody all day, and the largest crowd in one place.
- **What happened:** the day shows the three most notable event sentences, built by the engine from counted values only: missed car rides and the wish they cost, people turned away and where, wishes met yesterday but missed today, changed company, shared places nobody visited all day, the largest crowd, and people who met nobody. A pure scoring function (`scoreEvent`, `rankEvents`) ranks them and puts changes from yesterday first. Only a day with nothing to tell shows the single quiet line.
- **Resident cards:** people who broke the rule (`no`) or bent it (`technically`) are shown first and marked with colour and text.
- **Playback:** when a day result arrives the map plays itself from 7:00 and stops at 19:00. With reduced motion it opens on the last hour, 19:00.
- **Five days:** the first screen shows a hand-written ordinary day as the baseline (no model request). Each live day is one model request. After each day you can keep, edit, or remove the rule. After Day 5 you get a five-day timeline, a surprise title chosen by the code, and a Copy result button.
- **Fixed frame:** a rule cannot change the hours, the car, or a capacity. If a rule tries, the page says so, and the plan still uses the real limits.

## Pollinations

- Model: `openai/gpt-6-luna`.
- All calls go through `chatJson` in `js/api.js`. The key comes from `<polli-connect>`; the app never asks for a key in a text box.
- A live game makes **1 request per day, up to 5 requests** for the five days. If a reply has an unusable shape (for example, not JSON or no usable resident entry), the app asks **once more**, so a day uses at most 2 requests and a game at most 10.
- The ordinary baseline, the hand-written example, and all map playback make **0 requests**.
- Requests set `response_format: { type: "json_object" }` and `reasoning_effort: "none"`, and every message contains the word "JSON". A prompt includes all eight residents, yesterday's measured facts for each resident, and the fixed timetable and capacities. It asks for lines of 20 words or fewer, does not let all eight quietly obey (rule-benders and rule-breakers act when they have an excuse), and asks residents not to repeat the whole rule (at most 4 quoted words).
- Replies are checked in `js/engine.js`. Over-long readings or lines are accepted, and matching quotes around the model's `says` or `reading` are stripped. A short or broken plan is repaired: an unknown or missing place becomes home, a missing resident gets their usual day with no verdict on the rule (the card says that no answer came), and duplicates keep the first entry. If no usable shape comes back after the retry, the page shows an error and a Try again button.
- The one-line cost note is `COST_NOTE` in `js/app.js`: "Runs on your own balance; quest credit works."

## Run locally

There is no build step and nothing to install.

```sh
npx serve .
```

Then open the printed local address. Python's simple server also works:

```sh
python -m http.server 8000
```

The example game works without signing in. Live play needs the `<polli-connect>` button at the top right. The page loads that widget from jsDelivr and the footer badge image from GitHub, as provided in the starter.

## Tests

```sh
node --test
```

The tests cover capacity (including 3-seat houses), missed seats, full places, wish counting, lonely residents, empty place slots, rotation fairness, determinism, broken plans and replies, quote stripping, long model text, physical-limit notices, comparisons, event scoring and ranking, changed-first event choice, the quiet-day fallback, resident card ordering, the surprise title, the five-day timeline, the hand-written example, and prompt contents.

Syntax check each file:

```sh
node --check js/town.js
node --check js/engine.js
node --check js/demo.js
node --check js/app.js
node --check js/api.js
node --check tests/engine.test.js
```

## Files

- `js/town.js` — hand-written places, residents, wishes, usual days, example rules, model name.
- `js/engine.js` — pure repair, validation, simulation, events, comparisons, surprise, timeline text, prompts.
- `js/demo.js` — the hand-written five-day example (`Example, no sign-in needed. Written by hand, not live model output.`).
- `js/app.js` — DOM, views, request loop, map playback, copy button, the example note, and `COST_NOTE`.
- `js/api.js` — existing Pollinations wrapper, unchanged.
- `css/style.css` — the cream, navy, and red timetable-poster look.
- `tests/engine.test.js` — Node tests for the engine and demo data.

## Made with

Built with AI coding agents: DeepSeek V4.1 Flash wrote most of the code, Claude set the rules, ran live rounds and fixed what they showed.
