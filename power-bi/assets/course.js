// course.js — everything that belongs to this workshop only.
// The shared look and features come from study-notebook-design (loaded after this file).
// A workshop has ONE page (lessons/session.html) whose parts are the parts of the hour.

const COURSE_LESSONS = [
  { n: 1, step: "the workshop", title: "Data Analytics with Power BI", file: "session.html", ready: true,
    summary: "Everything from the one-hour workshop.", leaves: null },
];

const INSTALL = "https://learn.microsoft.com/power-bi/fundamentals/desktop-get-the-desktop";

window.COURSE = {
  id: "power-bi",
  pathLabel: "The workshop",
  lessons: COURSE_LESSONS,
  support: false,                  // no support note inside a workshop
  setup: [],
  install: INSTALL,
  csv: "data/corner_cafe_sales.csv",

  // Read by webinar.js on the home page
  webinar: {
    resources: [
      { icon: "📖", title: "The workshop", sum: "Every idea from the hour, with things to try.", href: "lessons/session.html", open: "Start" },
      { icon: "🧪", title: "Power BI playground", sum: "A small Power BI in your browser. Clean, measure and build the report yourself. Nothing to install.", href: "lessons/playground.html", open: "Try it" },
      { icon: "📄", title: "The sales data", sum: "corner_cafe_sales.csv: six months of café sales, a little messy on purpose.", href: "data/corner_cafe_sales.csv", open: "Download" },
      { icon: "💻", title: "Power BI Desktop", sum: "Free, for Windows. To build the report yourself afterwards.", href: INSTALL, open: "How to install" },
    ],
    parts: [
      { title: "What is data analytics?", sum: "Turning rows into answers, and the four kinds of questions. (10 min)", href: "lessons/session.html#1" },
      { title: "Meet Power BI", sum: "Get data, clean, model, show, share. And what tidy data looks like. (10 min)", href: "lessons/session.html#4" },
      { title: "Build a report", sum: "A live demo, then your turn in the in-browser Power BI playground. (25 min)", href: "lessons/session.html#6" },
      { title: "The manager's questions", sum: "Vote on real questions, check them in the report, and find out why sales dropped. (10 min)", href: "lessons/session.html#17" },
      { title: "Share it, and what next", sum: "Save, export and publish, then where to keep learning. (5 min)", href: "lessons/session.html#20" },
    ],
  },
};
