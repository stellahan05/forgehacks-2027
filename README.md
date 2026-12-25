# ForgeHacks 2027

UBC BizTech’s hardware hackathon site is static. Run `python3 -m http.server 8000 --bind 127.0.0.1` here and open [localhost](http://localhost:8000/). You can also open `index.html` directly for an offline preview.

- Edit the event, schedule, FAQ and sponsor links in `index.html`. Keep the dates in `ForgeHacks-2027.ics` in sync. Its all-day end date is the day after the event.
- The opening and BizBot share the `#controller` drawing in `index.html`. The F, contacts and traces sit over textures in `controller/`. The opening uses `engraving.js` and `engraving.css`.
- `main.js` drives the page interactions. `laser.js` and `laser.css` draw the scroll path. Layout lives in `style.css`, with separate styles for sponsors, the schedule and print.

For parallel work, start a branch from the latest `main` and open a pull request with desktop and mobile screenshots for visual changes.
