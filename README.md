# NEET Mock Analyzer

Browser-first NEET mock analysis and revision workspace. PDF.js reads native text; scanned pages are rendered and OCR'd in the browser using Tesseract.js. Rows are verified before the score is trusted.

## Local setup
~~~bash
npm install
npm run dev
~~~
Open http://localhost:3000.

## Checks
~~~bash
npm run typecheck
npm test
npm run build
~~~

## Privacy
PDFs and answers are processed in the browser, not uploaded to an application server. Tesseract may download worker and language assets from its CDN; the document itself stays local. Active tests are held in memory. Export a JSON backup before closing the tab.

## Parser scope
Initial parser targets result rows containing question number, your answer, correct answer, status and marker symbols. OCR icon recognition is imperfect; warnings and verification controls are provided. Extend the layout adapter in lib/parser.ts for additional coaching-provider formats.

## Deploy
Connect the GitHub repository to Vercel, select Next.js and run npm run build. No environment variables are required. Test scanned and text PDFs on a preview deployment before promoting to production.

## QA scope
Scoring unit tests are included. Full browser E2E and OCR regression testing remain to be completed against a stable fixture.
