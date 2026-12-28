# ForgeHacks 2027

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this folder and open [localhost](http://localhost:8000/). The site is static and needs no build step.

For an offline preview, open `index.html`. Use localhost to test downloads. Some browsers display the calendar as plain text when opening files directly.

- Edit the event, schedule, FAQ and sponsor links in `index.html`. Keep the dates in `ForgeHacks-2027.ics` in sync. Its all-day end date is the day after the event.
- Each timed row needs a stable `id` and a `time.event-time` with a Vancouver offset. The day picker, event links, phone poster and calendar downloads read the same rows. Mark key times with `class="milestone"`. Use a plain span for activities with no fixed start so they appear only in the timetable and poster.
- The opening and BizBot share the `#controller` drawing in `index.html`. The board, pin lighting and pressed switch in `controller/` line up with the same 336 × 316 drawing. Keep the contacts and F aligned with the paths in `engraving.js`. The chip lights the lettering on entry. Pressing the board sends another pulse.
- `main.js` drives the page interactions. `program.js` creates the poster and calendar files on demand. The event sheet in `print.css` fits Letter and A4.

## Layout

Start with the variables in `style.css`. Sponsor and schedule styles inherit them.

- Align headings, text and actions to `--gutter`. The content is 88% wide up to `--measure`. The opening and closing artwork also fit the height of the screen. The timetable extends one inset past the text so the times align with the heading.
- Use `--section-pad` between sections, `--heading-gap` below a heading and `--row-pad` inside a row. Keep the space above a linked section independent with `--jump-gap` so the fixed navigation clears it.
- Use `--divider` between related rows. Separate sections with space. Keep stronger seams and shadows on the physical controls and paper.
- Underline links in sentences. Give standalone actions a `--target` of at least 44px, a visible keyboard focus state and feedback that works with reduced motion.

For parallel work, start a branch from the latest `main` and open a pull request with desktop and mobile screenshots for visual changes.
