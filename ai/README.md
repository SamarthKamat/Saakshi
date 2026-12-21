# saakshi-ai: the Claude service

A small Node service that lets the Saakshi web app use Claude without the API key ever reaching a browser. The web app works without it; with it, four features appear (see "Claude, where the rules run out" in the [main README](../README.md)).

## Routes

| Route | Called when | Answer |
| --- | --- | --- |
| `GET /health` | The web app starts, to show whether Claude is connected | `{ ok, claude, model, left_today }` |
| `POST /api/interpret` | The rule-based parser could not read what the worker said | The values Claude found, each with the words it came from. The app reads them back to the worker |
| `POST /api/read-photo` | The phone could not read a photo's fields, or the pack asks yes/no questions about it | Readings with confidence and what Claude saw, answers to the checks, and whether the photo shows what was asked for |
| `POST /api/ask` | A reviewer asks about a visit | A streamed answer (server-sent events) that cites the dossier |
| `POST /api/draft-pack` | Someone drafts a task pack from an SOP in the studio | Progress events, then the pack JSON, a summary and Claude's assumptions |

Every request is validated before Claude is called. Speech, photos and drafts use structured outputs, so the app always gets the shape it expects. Worker words, dossiers and SOPs are passed to Claude as data, not instructions. If Claude declines a request on policy grounds, the API's server-side fallback answers it on another model in the same call.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | none | Required for Claude. Without it every route but `/health` answers `claude_not_configured` |
| `ALLOWED_ORIGINS` | the local dev addresses | Comma-separated web app addresses allowed to call the service. `https` is assumed when left out |
| `RATE_PER_10_MIN` | 40 | Claude calls per device in ten minutes |
| `DAILY_LIMIT` | 600 | Claude calls for the whole service per UTC day |
| `INTERPRET_EFFORT`, `PHOTO_EFFORT`, `ASK_EFFORT`, `DRAFT_EFFORT` | low, low, medium, medium | How hard Claude thinks for each route: `low`, `medium` or `high` |
| `CLAUDE_MODEL` | the current Opus model | Which Claude model to call |
| `PORT` | 8787 | Render sets this |

Set a monthly spend limit for the key in the Anthropic Console as well: the limits above protect a demo, not a budget.

## Run and test

```bash
npm ci
```

```bash
ANTHROPIC_API_KEY=your-key npm run dev
```

```bash
npm test
```

The tests need no key and make no network calls. Render builds it from the repository root (`cd ai && npm ci && npm run build`, then `node ai/dist/src/server.js`) because drafting uses the smart meter pack in `web/src/taskpacks` as its reference.
