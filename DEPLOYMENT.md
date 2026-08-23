# Deploying to Vercel

## 1. Push the repository

```bash
git init
git add .
git commit -m "SDS Manager tender qualification engine"
git remote add origin git@github.com:your-org/sds-tender-qualifier.git
git push -u origin main
```

## 2. Import into Vercel

New Project → import the repo. Vercel detects Next.js; the defaults are correct:

| Setting | Value |
|---|---|
| Framework | Next.js |
| Build command | `npm run build` |
| Output directory | `.next` |
| Install command | `npm install` |
| Node version | 18.x or later |

## 3. Environment variables

Set these under **Settings → Environment Variables**, for Production, Preview
and Development.

| Variable | Required | Default | What it does |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | no | — | Enables Layer 3. Without it the app runs in rules-only mode and says so on every result. |
| `ANTHROPIC_MODEL` | no | `claude-sonnet-4-6` | Swap to a cheaper model for bulk triage. |
| `MAX_LLM_CLAUSES` | no | `90` | Cost guard. Clauses beyond this are scored by rules only, and the result warns you. |
| `DISABLE_LLM` | no | `false` | Set `true` to force rules-only mode with a key still present. Useful for regression runs. |

Redeploy after changing any of these — Next.js reads them at build and runtime.

## 4. Function limits

`vercel.json` already requests what the analyze route needs:

```json
{
  "functions": {
    "app/api/analyze/route.ts": { "maxDuration": 300, "memory": 2048 }
  }
}
```

`maxDuration: 300` needs a **Pro plan or above**. On Hobby the ceiling is 60
seconds, which is enough for most tenders in rules-only mode but will time out
on a long document with the model layer enabled. Two options on Hobby:

- lower `MAX_LLM_CLAUSES` to about 30, or
- set `DISABLE_LLM=true` and run rules-only.

## 5. Upload size

Vercel caps request bodies at **4.5 MB** on serverless functions, below the app's
own 25 MB limit. Most tender PDFs are well under that. For larger files:

- upload to Vercel Blob or S3 from the browser, then post the URL to the route
  and fetch it server-side; or
- self-host on a container platform, where the 25 MB limit applies directly.

The extraction module already separates reading bytes from analysing them, so
switching the source is a change in `app/api/analyze/route.ts` only.

## 6. After deploying

Check the health endpoint:

```bash
curl https://your-app.vercel.app/api/analyze
```

```json
{
  "ok": true,
  "llmConfigured": true,
  "model": "claude-sonnet-4-6",
  "rulesVersion": "1.0.0",
  "capabilityCount": 36
}
```

`llmConfigured: false` means the key did not reach the function — check the
variable is set for the right environment and that you redeployed.

Then upload a tender and confirm the result header reads **Full analysis**
rather than **Rules only**.

---

## Troubleshooting

**Build fails fetching fonts.** Should not happen — fonts load at runtime via a
`<link>` in `app/layout.tsx`, not through `next/font`. If you reintroduce
`next/font/google`, the build machine needs access to `fonts.googleapis.com`.

**"This PDF contains almost no extractable text."** The file is a scan. The app
does not OCR. Run it through OCR first (`ocrmypdf in.pdf out.pdf`) and re-upload.

**Analysis returns no findings on a document you know is relevant.** Check the
page count and character count in the result header. A near-zero character count
means extraction failed; a healthy count with no findings means the vocabulary
needs extending — add the tender's phrasing on the Configuration page under
Criteria.

**Everything is coming back as human review.** Expected in rules-only mode on
passively drafted tenders. Add `ANTHROPIC_API_KEY` so Layer 3 can resolve
responsibility from context.

**Timeouts on long tenders.** Lower `MAX_LLM_CLAUSES`, or upgrade the plan for
`maxDuration: 300`. The clause budget is spent highest-priority-first, so
lowering it drops the least consequential clauses.

**Configuration changes have no effect.** Config is stored per browser. Check
the Save confirmation appeared — private browsing and strict storage settings
can block it, and the app will tell you when a save fails.
