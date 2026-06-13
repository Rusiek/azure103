# AI-103 Exam Prep — Azure AI Apps & Agents

A zero-dependency, static study app for Microsoft's **AI-103: Developing AI Apps and Agents on Azure** certification exam. 180 scenario-based questions, a timed exam simulator, filters, and local progress tracking — plain HTML/CSS/JS, no build step, no frameworks.

## What is AI-103?

AI-103 is Microsoft's Associate-level certification for engineers who design, build, and operationalize AI applications and agents on Azure — with heavy emphasis on **Azure AI Foundry**, **agentic solutions** (Agent Service, Semantic Kernel, Copilot Studio), **RAG pipelines**, and the Azure AI services for vision, language, speech, and document/information extraction. It replaces **AI-102**, which retires on **June 30, 2026**. The exam is 120 minutes and scenario-driven: it tests applied architectural decision-making, not definitions.

**Exam status:** beta as of April 2026 · GA targeted June 2026.

📄 Official exam page: <https://learn.microsoft.com/credentials/certifications/exams/ai-103/>

## Using the app

Open `index.html` in a browser — it works directly from disk (`file://`) or hosted (GitHub Pages). No install, no server required.

### Study mode (default tab)
- One question at a time with instant feedback after **Submit**: correct/incorrect badge, the correct answer highlighted, and a full explanation naming the Azure services involved.
- Keyboard: <kbd>Space</kbd>/<kbd>Enter</kbd> submit (and advance once answered), <kbd>→</kbd> next, <kbd>←</kbd> previous.
- A ✓/✗ micro-indicator on each card shows your last recorded result for that question.
- **Review mistakes** loads only questions you previously answered incorrectly.

### Exam mode
- 60 random questions, 120-minute countdown, no feedback during the run.
- Auto-submits at 00:00 (or submit manually). Unanswered questions count as incorrect.
- Results screen: overall %, per-domain %, time used — followed by a full review with explanations.

### Filters
- Checkboxes for difficulty (easy/medium/hard) and all 5 domains, a question-type radio, a **Reset filters** button, and an active-filter count badge on the Filters button.

### Stats tab
- Total answered, overall accuracy, current/best streak, per-domain accuracy (CSS bar chart), per-difficulty table, and **Clear all progress** (with confirmation).

Progress lives in your browser's `localStorage` — nothing leaves your machine.

## Question bank

`questions.json` holds 180 questions:

| Dimension | Distribution |
|---|---|
| Difficulty | easy 54 · medium 90 · hard 36 |
| Domain | planning 50 · agents 60 · computer_vision 23 · text_analysis 23 · information_extraction 24 |
| Type | ~60% single · ~20% multi-select · ~10% yes/no · ~10% sequence/matching |

## Hosting on GitHub Pages

1. Push this repository to GitHub.
2. **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = `main` (or your default), Folder = `/ (root)`.
3. Save. Your app appears at `https://<user>.github.io/<repo>/` within a minute or two.

## Contributing questions

Add entries to `questions.json` following this schema:

```json
{
  "id": "q181",
  "type": "single | multi | yesno | sequence | matching",
  "difficulty": "easy | medium | hard",
  "domain": "planning | agents | computer_vision | text_analysis | information_extraction",
  "stem": "Scenario-based stem, 2–5 sentences, realistic enterprise context.",
  "choices": ["A. ...", "B. ...", "C. ...", "D. ..."],
  "correct": ["A"],
  "explanation": "Why the answer is correct, why each distractor is wrong, naming the specific Azure service/SDK/Foundry component."
}
```

Notes:
- `yesno` questions omit `choices` and use `"correct": ["Yes"]` or `["No"]`.
- `sequence` questions list steps as choices; `correct` is the **ordered** array of letters.
- `multi`/`matching` use 2–3 correct letters out of up to 5 choices.
- Also update the copy embedded in `index.html` (`<script id="questions-data">`) so `file://` usage stays in sync — or regenerate it by pasting the new `questions.json` content into that tag.

### PR checklist
- [ ] Valid JSON (no trailing commas, UTF-8 without BOM)
- [ ] Unique `id`
- [ ] Scenario-based stem — no trivia or pure definitions
- [ ] Technically accurate for AI-103 as of the April 2026 beta
- [ ] Explanation names the specific Azure service/API/component and addresses each distractor
- [ ] Embedded copy in `index.html` updated to match `questions.json`

## Disclaimer

Unofficial community study material. Not affiliated with or endorsed by Microsoft. Question content is original and written for exam-style practice; it does not reproduce actual exam items.
