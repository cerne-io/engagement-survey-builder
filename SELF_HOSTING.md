# Self-Hosting Guide: Engagement Survey Builder

This guide provides instructions for setting up the Engagement Survey Builder on your own infrastructure using Supabase.

## Prerequisites

1.  **Supabase Project**: Create a new project at [supabase.com](https://supabase.com).
2.  **Supabase CLI**: Install the CLI on your local machine ([Instructions](https://supabase.com/docs/guides/cli)).
3.  **Optional Infrastructure**:
    *   **Cloudflare Turnstile**: Recommended for bot protection on survey submissions.

---

## Environment Variables (Frontend)

Create a `.env` file in the root directory with the following variables:

| Variable | Description |
| :--- | :--- |
| `VITE_SUPABASE_URL` | Your Supabase Project URL. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Your Supabase Publishable Key. |
| `VITE_TURNSTILE_SITE_KEY` | (Optional) Cloudflare Turnstile site key. If omitted, Turnstile is bypassed. |
| `VITE_APP_URL` | Your public app URL (Default: window.location.origin). |

---

## Supabase Edge Functions Secrets

You must set the following secrets in your Supabase project (Project Settings > Edge Functions):

| Secret | Description |
| :--- | :--- |
| `TURNSTILE_SECRET_KEY` | (Optional) Required if using Cloudflare Turnstile. |

---

## Database Setup

1.  **Initialize CLI**: Login and link your project:
    ```bash
    supabase login
    supabase link --project-ref YOUR_PROJECT_ID
    ```
2.  **Run Scripts**: Go to the **SQL Editor** in your Supabase dashboard and execute:
    *   Run [supabase/schema.sql](supabase/schema.sql) to create tables, RLS policies, and RPC functions.
    *   Run [supabase/storage.sql](supabase/storage.sql) to set up storage buckets and permissions.
    *   Run [supabase/template_data.sql](supabase/template_data.sql) to seed default templates.

## Developer Tools (Optional)

### Generating TypeScript Types

If you modify the database schema, you can regenerate the TypeScript types used by the frontend:
```bash
npx supabase gen types typescript --project-id YOUR_PROJECT_ID > src/integrations/supabase/types.ts
```

### Database Migrations

For production environments, we recommend using Supabase Migrations to manage schema changes:
```bash
supabase db pull # Pull current schema
supabase migration new init # Create a new migration file
```

---

## Deployment

### Frontend (Vite)

Build and deploy the frontend to your preferred host (Vercel, Netlify, or self-hosted static server):

```bash
npm install
npm run build
```

### Edge Functions

Deploy the functions using the Supabase CLI:

```bash
supabase functions deploy
```

---

## White-Labeling

To fully white-label the platform:
1.  Replace `public/favicon.svg` and `public/og-image.png` with your own logos.
2.  Update `src/pages/Terms.tsx` and `src/pages/Privacy.tsx` to fill in your company name and jurisdiction placeholders.
