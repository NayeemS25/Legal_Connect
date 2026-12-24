# Legal Connect

Helps people in India understand legal documents and reach verified lawyers. Built with Next.js 15, TypeScript, Tailwind CSS and Supabase.

| Role | What they can do |
|---|---|
| Client | Store documents, pull out key facts, ask the AI assistant, find lawyers by problem and past cases, request consultations, message and rate |
| Lawyer | Build a public profile with a case history, accept requests, message clients, see ratings |
| Researcher | Share a document library, analyse pasted text |

## Set up

Needs Node.js 22.18 or newer.

1. `npm install`
2. Create a project at [supabase.com](https://supabase.com). In **SQL Editor**, run `database/schema.sql`, then `part2.sql`, `part3.sql` and `part4.sql`. For test data, see `demo_lawyers.sql` in `database/README.md`.
3. Copy `.env.example` to `.env.local` and fill in the two Supabase values.
4. In Supabase, open **Authentication -> URL Configuration**. Set **Site URL** to your address (such as `http://localhost:3000`) and add the same address followed by `/**` to **Redirect URLs**.
5. `npm run dev`

## Free AI setup

Fact extraction works without AI. The assistant and written summaries need an AI service:

1. Create a free key at [console.groq.com/keys](https://console.groq.com/keys).
2. Set `AI_BASE_URL`, `AI_MODEL` and `AI_API_KEY` in `.env.local` as shown in `.env.example`, then restart.

Free tiers have daily limits and models get retired, so check the provider's current limits, model list and data policy. Any OpenAI-compatible service works, including [Ollama](https://ollama.com) on your own computer (`AI_BASE_URL=http://localhost:11434/v1`, no key).

## Verify a lawyer

New lawyers are hidden until you check their Bar Council registration. In Supabase, open **Table Editor -> lawyer_profiles** and set `verification_status` to `verified`.

## Checks

```bash
npm run lint
npm test        # fact extraction, and database security rules on a temporary database
npm run build
```

GitHub Actions runs the same checks on every push.

## Before you launch

- Have a lawyer review `/privacy` and `/terms`. They are drafts.
- Remove the demo lawyers (see `database/README.md`).
- Ask a lawyer whether public case results and client reviews fit the Bar Council of India's advertising rules.
- Set `NEXT_PUBLIC_CONTACT_EMAIL`.
- Add your own SMTP service in Supabase. The built-in email is for testing and sends only a few messages an hour.
- Set the same environment variables on your host, and add the live address to the Supabase URL settings.
- Check your host's and Supabase's free-plan rules on commercial use, backups and inactive projects.

## Project structure

```
src/app/          Pages and API routes: (auth), (dashboard)/client, lawyer, researcher, api
src/components/   Shared interface parts
src/lib/          Supabase, fact extraction and server helpers (lib/server)
database/         SQL to run in Supabase
tests/            Automated checks
ml/api/           Experimental outcome predictor (Flask)
ml/notebooks/     How the predictor was trained
```

## Outcome predictor

An experimental demo in `ml/api`, trained on about 130 mostly synthetic examples. It did no better than guessing when given only the facts of a case, so it is hidden by default. Ignore the high scores in `metadata.json`: they come from examples that already contain the result.

To try it locally:

```bash
pip install -r ml/api/requirements.txt
python ml/api/flask_api_prod.py
```

Then set `NEXT_PUBLIC_ENABLE_PREDICTOR=true` in `.env.local` and restart the app. The training data is not in this repository.
