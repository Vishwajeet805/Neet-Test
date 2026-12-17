# NEET.mock

<p align="center">
  <strong>A focused NEET OMR practice and performance-tracking workspace.</strong>
  <br />
  Solve with your physical question paper. Record responses digitally. Upload the answer key. Understand your performance.
  <br /><br />
  <a href="https://neet-test-lac.vercel.app">Live application</a> ·
  <a href="https://github.com/Vishwajeet805/Neet-Test/issues">Report a bug</a> ·
  <a href="https://github.com/Vishwajeet805/Neet-Test">Source code</a>
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Auth%20%26%20Database-3FCF8E?logo=supabase&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/Status-In%20Development-orange" />
</p>

---

## ✨ What is NEET.mock?

NEET.mock is a web-based practice and analysis tool for students preparing for NEET. It recreates the **OMR response-sheet workflow** digitally while allowing students to continue solving from their own physical question papers.

The workflow is simple:

1. Start a test and give it a name.
2. Solve your physical question paper.
3. Record your selected options in the 180-question digital OMR sheet.
4. Upload that test's answer-key PDF.
5. Review the extracted answer key, correct any uncertain entries, and evaluate the attempt.
6. Explore your result, subject-wise performance, question-level responses, and mistakes.

> **Important:** NEET.mock is not a question bank or a digital question-paper reader. It does not provide question statements or options. Students use their own question paper and answer key.

## 🚀 Features

### 📝 Digital OMR test experience
- NEET-style response sheet with 180 questions and four options per question.
- Four subject sections: Physics, Chemistry, Botany, and Zoology.
- 180-minute test duration with a familiar OMR workflow.
- Named tests so attempts are easy to identify in history.
- Mark questions for review and revisit them during the attempt.
- Submitted or paused attempts are protected from further response edits.

### 📄 Answer-key PDF processing
- Upload an answer-key PDF for an attempt.
- Extract answer data in the browser using PDF.js.
- Review extracted answers before evaluation.
- Manually correct missing or incorrectly extracted entries.
- Conservative parsing: headings and ordinary prose should not be treated as answer rows.

### 📊 Detailed result analysis
- Overall score, accuracy, attempted, correct, incorrect, and skipped counts.
- NEET-style marking: **+4** for correct, **−1** for incorrect, and **0** for unanswered.
- Subject-wise score and performance breakdown.
- Question-level review with selected answer, correct answer, and outcome.
- Starred and review-question summaries.
- Print-friendly reports that can be saved as PDF.

### 🧠 Post-test mistake analysis
Turn a test result into an actionable learning loop:
- Review incorrect questions and questions you starred or flagged.
- Classify the reason: conceptual, factual, formula, calculation, question-reading, guessing, or time-pressure error.
- Add your own explanation of what went wrong.
- Write a concrete correction or action for the next test.
- Track analysis progress without changing the submitted answers or score.

### 📚 Test history and performance
- Unified history for new OMR attempts and imported historical results.
- Dashboard summaries, best score, average accuracy, and score trends.
- Filter performance by all tests, imported results, or new OMR tests.
- Open detailed reports for individual attempts.
- Compare two eligible OMR attempts side by side.
- Import and export historical results using a versioned JSON format.
- Preserve unavailable historical values as unavailable instead of guessing missing data.

### 💾 Local-first saving and cloud backup
- Save attempt data to browser IndexedDB first.
- Restore locally saved work after a refresh or browser restart.
- Queue pending cloud backups in a durable local outbox.
- Sync authenticated student data to Supabase when available.
- Retry pending backups after reconnecting or reopening the workspace.
- Keep local work available if cloud sync fails.

### 🔐 Account and data protection
- Supabase authentication for student accounts.
- Row Level Security (RLS) for student-owned records.
- Answer-key PDFs stored in a private Supabase Storage bucket.
- Owner checks for cloud reads and writes.
- No service-role key in browser-side configuration.

## 🧰 Tech stack

| Area | Technology |
|---|---|
| Frontend | React 19 |
| Language | TypeScript |
| Build tool | Vite |
| Routing | React Router |
| Authentication & cloud database | Supabase |
| Local persistence | IndexedDB |
| PDF text extraction | PDF.js |
| Automated tests | Vitest |
| Deployment | Vercel |

## 🏁 Run locally

### Prerequisites

- Node.js **20.19+ or 22.12+**
- npm
- A Supabase project for authentication and cloud backup

### 1. Clone the repository

```bash
git clone https://github.com/Vishwajeet805/Neet-Test.git
cd Neet-Test
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a local environment file from the example:

**PowerShell**
```powershell
Copy-Item .env.example .env.local
```

**macOS / Linux**
```bash
cp .env.example .env.local
```

Add your Supabase project details:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

Use the project's publishable key (or legacy anon key). **Never put a Supabase service-role key in a `VITE_*` variable or frontend code.**

### 4. Configure Supabase

1. Create a project in the Supabase Dashboard.
2. Open **SQL Editor**.
3. Apply the SQL migrations in `supabase/migrations/` in chronological order.
4. Enable the authentication method used by the application and configure your local and deployed redirect URLs.
5. Keep the answer-key Storage bucket private and retain the ownership policies defined by the migrations.

The migration files are the source of truth for the database schema, grants, RLS policies, and Storage policies. Do not replace them with broad public access.

### 5. Start the development server

```bash
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

## 🧪 Quality checks

Run the project's checks before submitting changes:

```bash
npm run typecheck
npm test
npm run build
```

Available npm scripts:

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Run the TypeScript project checks |
| `npm test` | Run the Vitest test suite |
| `npm run build` | Type-check and create the production build |
| `npm run preview` | Preview the production build locally |

## 🗂️ Project documentation

The repository includes deeper engineering documentation:

- **[Roadmap](roadmap.md)** — delivery phases, current progress, pending verification, and deferred work.
- **[Product & technical specification](docs/specification.md)** — product behaviour, scoring, persistence, data model, security, and acceptance criteria.
- **[Agent & contributor rules](docs/agents.md)** — engineering constraints, testing expectations, and security rules.

Please read these documents before making architectural or data-model changes.

## 🔒 Data safety notes

- IndexedDB is the immediate local recovery layer; it is **not** a substitute for a cloud backup.
- Clearing browser site data can remove locally stored attempts that have not been backed up.
- A visible local save does not automatically mean the Supabase backup has completed.
- Cloud availability does not remove the need to verify local persistence and recovery behaviour.
- Production readiness still depends on end-to-end checks for multi-user RLS isolation, private PDF access, offline recovery, and interrupted uploads.

## 🛣️ Roadmap

The project is actively evolving. Current priorities include:

- End-to-end recovery and cloud-sync verification across real browsers.
- Two-account verification of student data isolation and private answer-key access.
- Validation against more answer-key PDF layouts.
- Verification of historical-result imports and mixed test-history analytics.
- Continued responsive UI and usability improvements.

The detailed, up-to-date checklist lives in **[roadmap.md](roadmap.md)**.

## 🤝 Contributing

Contributions, bug reports, and thoughtful suggestions are welcome.

1. Check the existing documentation and open issues first.
2. For a significant change, open an issue to discuss the approach.
3. Create a focused branch for your work.
4. Add or update tests for changed behaviour.
5. Update the relevant documentation in the same pull request.
6. Run typecheck, tests, and the production build before requesting review.

Please avoid changes that weaken student data isolation, remove local-first persistence, or silently invent missing historical result data.

## 👨‍💻 Maintainer

**Vishwajeet Singh**  
B.Tech Computer Science Engineering student · Builder of NEET.mock

- GitHub: [@Vishwajeet805](https://github.com/Vishwajeet805)

---

<p align="center">
  <strong>Practice consistently. Analyse honestly. Improve with every test. 💙</strong>
  <br />
  <sub>Built to make every NEET mock attempt more useful than the last.</sub>
</p>
