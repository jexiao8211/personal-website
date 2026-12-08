/*
 * content.js — every word on the section pages. THIS IS THE FILE TO EDIT.
 *
 * Each page has:
 *   key   the word in the address (/#work). Leave these four as they are.
 *   name  the heading, and the label in the bar along the top.
 *   lede  the sentence or two under the heading.
 *   rows  the entries, one per line: ['Title', 'What it says', 'small print'].
 *         Leave the small print as '' for none. Add or remove lines freely.
 *         For a job, 'What it says' can be a list of points in [ ], one
 *         bullet each, and a fourth item adds a line under the title:
 *         ['Company', ['point', 'point'], 'small print', 'Role · dates'].
 *         A fifth item is a link shown on its own line at the bottom:
 *         ['Project', 'What it is', 'small print', '', 'github.com/you/repo'].
 *
 * Wrap words in **double stars** to make them bold.
 *
 * Keep the quote marks and commas as they are. To put an apostrophe inside
 * the words, wrap that piece in "double quotes" instead: "Jerry's notes".
 */

export const NAME = 'Jerry Xiao'; // shown at the left of the bar

export const SECTIONS = [
  { key: 'work', name: 'Work', lede: "Founding engineer at a healthcare scheduling startup, and before that quant analytics at KeyBank.", rows: [
    ["Describe", [
      "Built scheduling engine from scratch: fairness-weighted constraint optimization in Python and Rust on AWS, driven by a patient-demand forecast; cut a month's schedule generation from up to 8 hours in clients' previous software to **under 10 minutes**, then scaled it to 1M-variable models (one production run from 30 min to **about 1 min**)",
      "Ran in-person pilots with 6 physician groups end to end: scheduling time down **70–85%**, provider complaints 4–5 a quarter to **zero**; clients rated its fairness 10/10, vs. 5/10 for their previous software",
      "Built schedules live with clients' schedulers during 2 onsite rollout weeks; one group moved its own cutover date earlier",
      "Developed patient-demand forecast, cut its error by **33%**, and shipped staffing and cost-forecast features on it; optimized schedules saved one client **$42k a month** in staffing costs",
      "Shipped web and iOS/Android features to **500+ clinicians**: availability, holidays, payroll, push notifications",
      "Designed many of the platform's core flows directly with clients, from mockups to shipped: navigation, scheduling editor, forecasting, shift templates, provider rules, reports and shift marketplace",
      "Redesigned shift marketplace (trades, pickups, callouts) around configurable rules after auditing it end to end, and closed a double-booking bug",
      "Led scheduling's migration from per-client monoliths (3 codebases, 11 AWS stacks) to **multi-tenant service-oriented architecture**: monorepo of independently deployed and scaled services (ECS Fargate, CDK) built to serve any number of clients",
      "Led team's move to AI-native development: built Claude Code plugins covering entire SDLC (planning, ticketing, PR prep, AI code review, pre-merge checks, deploys, security and UX reviews), adopted as team standard; merged **1,100+ PRs**, mostly by directing coding agents gated by written specs and automated checks",
      "Owned product for 6-person scheduling team: roadmap, specs, sprint planning, weekly 1:1s",
    ], "Python · Rust · TypeScript · React Native · PostgreSQL · AWS · Claude Code", "Founding Engineer, Product & ML · healthcare scheduling startup · Jan–Dec 2026"],
    ["KeyBank", [
      "Designed automated validation tests for entity-resolution ML pipelines (Python, Scala/Spark, BigQuery) and authored monitoring documentation adopted by the platform team",
      "Traced data parsing and integration flaws to their root causes during platform build, leading to fixes and better-tuned platform settings",
    ], "Python · Scala · Spark · BigQuery", "Anti-Money Laundering Quant Analytics Associate · Jul 2025 – Feb 2026"],
    ["KeyBank", [
      "Built client-attrition models and Airflow ETL pipelines that sent automated alerts to client-facing teams; validated statistical and ML credit-risk models, catching critical implementation errors",
      "Built Tableau dashboard and automated alerts so a director could confirm every new client passed its 3 compliance checks",
      "Validated move of bank's credit-loss system to Google Cloud, finding a data-sorting bug that skewed its output",
    ], "Python · SQL · Airflow · Tableau · Google Cloud", "Rotational Quant Analyst, Commercial Analytics & Model Risk · Aug 2024 – Jul 2025"],
  ] },
  { key: 'projects', name: 'Projects', lede: 'Things I build on my own time.', rows: [
    ["Room Planner", "Web app where Claude turns 1–3 photos of a room into an editable 3D model, then finds real products in chat and previews them at true scale.", "2026 · React · Three.js · TypeScript · Claude Agent SDK · Playwright", "", "github.com/jexiao8211/room-planner"],
    ["CareLoop", "AI voice agent that calls patients after discharge in English or Spanish, teaches the care plan and flags problems to the care team; led the spec and pitch, built the demo integration.", "Oracle HackTN 2026 · FastAPI · OCI Generative AI", "", "github.com/jexiao8211/careloop"],
    ["Personal website", "This site: a small foggy forest drawn in 3D in the browser, early-2000s console style, with every shape and texture made in code.", "2026 · three.js · Vite", "", "github.com/jexiao8211/personal-website"],
    ["Quadrophonic", "Pipeline that turns animal videos into music by tracking each paw with pose-estimation models and playing a note on every footstep, pitched by speed.", "2025 · Python · PyTorch · DeepLabCut", "", "github.com/jexiao8211/quadrophonic"],
    ["Seraphany Archive", "Vintage-clothing storefront built for friends in place of Shopify.", "React · TypeScript · FastAPI · JWT auth", "", "github.com/jexiao8211/seraphany_archive"],
    ["Credit Card Fraud Detection", "Fraud classifier for a dataset where only 0.17% of transactions are fraud; autoencoder features plus bagged models reached 0.98 precision and 0.86 recall.", "2024 · Python · scikit-learn · Keras", "", "github.com/jexiao8211/Credit-Card-Fraud-Detection"],
  ] },
  { key: 'about', name: 'About', lede: "Product engineer in Nashville, TN.", rows: [
    ["My values", "I see my work as a reflection of myself. My favorite part of engineering is design, whether that's a user experience or a system's architecture, and I want everything I make to be intentional and tasteful. I enjoy every step of the process: talking with clients to understand what they actually need, getting my teammates behind a shared vision, and then designing the architecture, the code and the UX to match.", ""],
    ["Education", "B.S. in Data Science and Analytics, Case Western Reserve University. GPA 3.97/4.00, summa cum laude; Michelson & Morley STEM Scholarship.", "2024"],
  ] },
  { key: 'contact', name: 'Contact', lede: 'Email is the best way to reach me.', rows: [
    ["Email", "jexiao8211@gmail.com", ""],
    ["LinkedIn", "linkedin.com/in/jerry-xiao-9bb910205", ""],
    ["GitHub", "github.com/jexiao8211", ""],
    ["X", "x.com/datafawn_/all", ""],
  ] },
];
