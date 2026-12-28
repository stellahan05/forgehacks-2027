# ForgeHacks 2027

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this folder and open [localhost](http://localhost:8000/). The site is static and needs no build step.

For an offline preview, open `index.html`. Use localhost to test downloads. Some browsers display the calendar as plain text when opening files directly.

- Edit the event, schedule, FAQ and sponsor links in `index.html`. Keep the dates in `ForgeHacks-2027.ics` in sync. Its all-day end date is the day after the event.
- Each timed row needs a stable `id` and a `time.event-time` with a Vancouver offset. The dial, phone poster and calendar downloads read the same rows. Mark key times with `class="milestone"`. Use a plain span for activities with no fixed start so they appear only in the timetable and poster.
- The opening and BizBot share the `#controller` drawing in `index.html`. The board render and pressed switch in `controller/` line up with the same 336 × 316 drawing. Keep the contacts and F aligned with the paths in `engraving.js`. The opening runs on page entry. Pressing the board sends a pulse through the lettering.
- `main.js` drives the page interactions. `program.js` creates the poster and calendar files on demand. `laser.js` and `laser.css` draw the scroll path. Layout lives in `style.css`, with separate styles for sponsors, the schedule and print.

For parallel work, start a branch from the latest `main` and open a pull request with desktop and mobile screenshots for visual changes.
