/*
 * content.js — every word on the section pages. THIS IS THE FILE TO EDIT.
 *
 * Each page has:
 *   key   the word in the address (/#work). Leave these four as they are.
 *   name  the heading, and the label in the bar along the top.
 *   lede  the sentence or two under the heading.
 *   rows  the entries, one per line: ['Title', 'What it says', 'small print'].
 *         Leave the small print as '' for none. Add or remove lines freely.
 *
 * Keep the quote marks and commas as they are. To put an apostrophe inside
 * the words, wrap that piece in "double quotes" instead: "Jerry's notes".
 */

export const NAME = 'Jerry Xiao'; // shown at the left of the bar

export const SECTIONS = [
  { key: 'work', name: 'Work', lede: "Founding engineer at a healthcare scheduling startup: I built the scheduling engine and the forecast behind it, ran pilots with clients in person, and led product for the scheduling team.", rows: [
    ['Scheduling engine', "Built the scheduling engine from scratch: fairness-weighted constraint optimization in Python and Rust on AWS, driven by a patient-demand forecast. It cut a month's schedule from up to 8 hours in clients' previous software to under 10 minutes, then scaled to 1M-variable models.", 'Describe · 2026 · optimization · Python · Rust · AWS'],
    ['Pilots with physician groups', "Ran in-person pilots with 6 physician groups end to end: scheduling time down 70–85%, provider complaints from 4–5 a quarter to zero. Clients rated its fairness 10/10, vs. 5/10 for their previous software.", 'Describe · 2026 · client deployments'],
    ['Patient-demand forecast', 'Developed the patient-demand forecast that drives the engine, cut its error by 33%, and shipped staffing and cost-forecast features on it.', 'Describe · 2026 · machine learning · forecasting'],
    ['Product and design', "Designed many of the platform's core flows directly with clients, from mockups to shipped, and shipped web and iOS/Android features to 500+ clinicians. Owned product for the 6-person scheduling team: roadmap, specs, sprint planning.", 'Describe · 2026 · product · UX · React · React Native'],
    ['Platform migration', "Led scheduling's migration from per-client monoliths (3 codebases, 11 AWS stacks) to a multi-tenant, service-oriented architecture: a monorepo of independently deployed and scaled services built to serve any number of clients. Fixes now ship once instead of 2–3 times.", 'Describe · 2026 · architecture · AWS ECS Fargate · CDK · PostgreSQL'],
    ['AI-native development', "Led the team's move to AI-native development: Claude Code plugins covering the whole development lifecycle, adopted as the team standard. Merged 1,100+ PRs, mostly by directing coding agents gated by written specs and automated checks.", 'Describe · 2026 · Claude Code · agents'],
    ['Quant analytics, KeyBank', 'Designed automated validation tests for entity-resolution ML pipelines, built client-attrition models and Airflow ETL pipelines, and validated credit-risk models.', '2024–2026 · Python · Scala/Spark · BigQuery · Airflow'],
  ] },
  { key: 'projects', name: 'Projects', lede: 'Things I build on my own time.', rows: [
    ['Room Planner', 'Web app where Claude turns 1–3 photos of a room into an editable 3D model, then finds real products in chat and previews them at true scale.', '2026 · React · Three.js · Claude Agent SDK · github.com/jexiao8211/room-planner'],
    ['CareLoop', 'AI voice agent that calls patients after discharge in English or Spanish, teaches the care plan and flags problems to the care team. Led the spec and pitch, built the demo integration.', 'Oracle HackTN 2026 · FastAPI · OCI Generative AI · github.com/jexiao8211/careloop'],
    ['Quadrophonic', 'Pipeline that turns animal videos into music by tracking each paw with pose-estimation models and playing a note on every footstep, pitched by speed.', '2025 · Python · PyTorch · DeepLabCut · github.com/jexiao8211/quadrophonic'],
    ['Seraphany Archive', 'Vintage-clothing storefront built for friends in place of Shopify.', 'React · TypeScript · FastAPI · github.com/jexiao8211/seraphany_archive'],
  ] },
  { key: 'about', name: 'About', lede: 'Product engineer in Nashville, TN. I like building the whole thing: the model, the product around it, and the rollout with the people who use it.', rows: [
    ['Now', 'Looking for my next product engineering role.', ''],
    ['Before', 'Founding engineer at Describe, a healthcare scheduling startup (2026). Quant analytics at KeyBank (2024–2026).', ''],
    ['School', 'B.S. in Data Science and Analytics, Case Western Reserve University, summa cum laude (2024).', ''],
  ] },
  { key: 'contact', name: 'Contact', lede: 'Email is the best way to reach me.', rows: [
    ['Email', 'jexiao8211@gmail.com', ''],
    ['Elsewhere', 'linkedin.com/in/jerry-xiao-9bb910205 · github.com/jexiao8211', ''],
  ] },
];
