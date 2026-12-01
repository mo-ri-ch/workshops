# Workshops — notes for Claude

- Every future workshop or session goes here, one folder per workshop (Rishal, 1 Dec 2026). Don't create a
  new repo for a session. (Deep Learning and the GenAI webinar keep their own older repos.)
- Follow study-notebook-design/GUIDELINES.md (Rishal's design advice). Build each one from `starter-webinar/`.
- Each folder is served unlisted at gradlabs.in/learn/<slug>/ (an `EXTERNAL_COURSES` entry in the site repo with
  origin https://mo-ri-ch.github.io/workshops/<folder>, `unlisted: true` and an `activity`), and listed only on the
  unlisted gradlabs.in/activities page.
- Unlisted: keep `<meta name="robots" content="noindex, nofollow">` on every page. No date, time or speaker: sessions repeat.
- Each workshop's `COURSE.id` must be unique, because notes and progress are saved under it.
- Check every page in light, dark and a phone width (no sideways scrolling) before pushing.

## power-bi/ — Data Analytics with Power BI (1 hour)
- For college students, stand-alone: no Gradient AI Labs branding or links.
- Not hands-on (Rishal, 1 Dec 2026): the presenter builds the report live in Power BI Desktop; the audience
  joins the page's activities and the "🗳️ Predict" votes (vote first, then the presenter clicks to check).
  The click-by-click steps stay on the pages so students can rebuild it at home.
- Power BI playground (Rishal, 1 Dec 2026: "interactive, try it without installing"): lessons/playground.html +
  assets/playground.js/.css. A small Power BI: Get data dialog, Power Query (Remove Blank Rows, Remove Duplicates,
  Trim, Capitalize Each Word, Custom Column, Remove Column; Applied steps with ✕; ▾ shows a column's values),
  Close & Apply, DAX measures (SUM, AVERAGE, MIN, MAX, COUNT, DISTINCTCOUNT, COUNTROWS, SUMX, AVERAGEX, DIVIDE,
  ROUND, ABS; [Measure] refs), visuals (card, bar, line, table, slicer) with field wells, click or drag, and
  cross-filtering. 14 tasks tick themselves off. State in localStorage "power-bi-playground".
  Linked from the "Your turn" page after the demo, the home page and the last page. Test the whole task list
  in a browser after any change (all 14 should tick, Total Sales 309.81K, Campus → 97.17K / 64.38%).
- Data: data/corner_cafe_sales.csv (fictional café, 3 outlets, Jan–Jun 2026; messy on purpose: 12 outlet spellings,
  9 blank rows, 12 repeated orders) and assets/data.js (the clean rows, for the activities). Both are made by
  make_data.py (kept outside this repo, seed 7). Every number quoted on a page must match the data:
  clean 1,873 rows, Total Sales ₹3,09,810, Profit ₹2,00,592, Profit % 64.75%.
- Timing: 0:00 analytics · 0:10 Meet Power BI · 0:20 demo · 0:45 the manager's questions · 0:55 share, questions.
