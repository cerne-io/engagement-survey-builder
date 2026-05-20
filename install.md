# Supabase Integration and Setup Guide

This guide walks you through setting up a Supabase project and connecting it to the Engagement Survey Builder.

---

## 1. Create a Supabase Project

1. Go to the [Supabase Dashboard](https://supabase.com) and log in or sign up.
2. Click **New project** and select/create your organization.
3. Configure the project details:
   - **Name**: e.g., `engagement-survey-builder`
   - **Database Password**: Set a strong password (and save it securely).
   - **Region**: Choose a region close to your users.
4. Click **Create new project** and wait for the database/services to provision (this takes 1–2 minutes).

---

## 2. Retrieve API Credentials

Once the project is ready:
1. Navigate to **Project Settings** (gear icon in the sidebar) > **API**.
2. Find the **Project API keys**:
   - Copy the **Project URL** (e.g., `https://your-project-id.supabase.co`).
   - Copy the **anon / public** key (under `anon` / `public`).
3. Note your **Project Reference ID** (which is also the subdomain of your Project URL, e.g., `your-project-id`).

---

## 3. Configure Local Environment Variables

1. In the project root, copy the `.env.example` template to create a `.env` file:
   ```bash
   cp .env.example .env
   ```
2. Open `.env` and fill in the values with the credentials you retrieved in Step 2, including the Turnstile site key:
   ```env
   VITE_SUPABASE_PROJECT_ID="your-supabase-project-id"
   VITE_SUPABASE_URL="https://your-supabase-project-id.supabase.co"
   VITE_SUPABASE_PUBLISHABLE_KEY="your-anon-public-key"
   VITE_TURNSTILE_SITE_KEY="your-cloudflare-turnstile-site-key"
   ```

---

## 4. Configure Cloudflare Turnstile (CAPTCHA)

To protect authentication endpoints (Sign In, Sign Up, and Password Reset) against brute force and credential stuffing attacks, this project requires Cloudflare Turnstile.

### Step A: Retrieve Turnstile Keys
1. Go to the [Cloudflare Dashboard](https://dash.cloudflare.com/) and navigate to **Turnstile**.
2. Click **Add widget**:
   - **Widget Name**: `engagement-survey-builder` (or similar)
   - **Domain**: Add your deployment domain(s). For local development, `localhost` and `127.0.0.1` are supported.
   - **Widget Mode**: Managed (Recommended)
3. Copy the generated **Site Key** and **Secret Key**.

> [!NOTE]
> **For Local Development & Testing**:
> You can use Cloudflare's dummy test keys which always pass verification:
> - **Site Key**: `1x00000000000000000000AA`
> - **Secret Key**: `1x00000000000000000000000000000000AA`

### Step B: Enable CAPTCHA in Supabase
1. In the [Supabase Dashboard](https://supabase.com), go to your project.
2. Navigate to **Project Settings** > **Auth** (under Infrastructure).
3. Scroll down to the **Security and Protection** section.
4. Toggle **Enable CAPTCHA protection**.
5. Select **Cloudflare Turnstile** as the CAPTCHA provider.
6. Enter your Turnstile **Secret Key** (or the dummy secret key `1x00000000000000000000000000000000AA` for local testing).
7. Click **Save**.

### Step C: Update Local Environment Variables
Ensure `VITE_TURNSTILE_SITE_KEY` is defined in your `.env` file:
```env
VITE_TURNSTILE_SITE_KEY="your-cloudflare-turnstile-site-key"
```
*(Use `1x00000000000000000000AA` if you want to use the dummy test keys locally).*

---

## 5. Apply Database Migrations

You can set up the database schema (tables, custom triggers, security functions, and RLS policies) using either the **Supabase CLI** or the **Supabase Web Console SQL Editor**.

### Option A: Using the Supabase CLI (Recommended)

1. Ensure the Supabase CLI is installed on your local machine. If not, install it using:
   ```bash
   # macOS (using Homebrew)
   brew install supabase/tap/supabase

   # Windows/Linux/other installation methods:
   # See https://supabase.com/docs/guides/cli
   ```
2. Log in to your Supabase account:
   ```bash
   supabase login
   ```
3. Link your local project directory to your remote Supabase project:
   ```bash
   supabase link --project-ref your-supabase-project-id
   ```
   *Note: It will prompt you for the Database Password you set in Step 1.*
4. Apply the migrations in the `supabase/migrations/` folder directly to your remote database:
   ```bash
   supabase db push
   ```

### Option B: Manual SQL Editor Setup (Alternative)

If you prefer not to use the CLI, you can apply migrations manually via the web UI:
1. Open the [Supabase Dashboard](https://supabase.com) and navigate to your project.
2. Select **SQL Editor** from the left sidebar.
3. Click **New query**.
4. Run each migration file located under `supabase/migrations/` sequentially in ascending alphabetical/chronological order.
   - For example, start with `20260423152254_adef24f6-d9e5-4a35-b36d-b5b4ee7cb949.sql`, copy its content, paste it into the editor, and click **Run**.
   - Repeat this for each subsequent `.sql` file in the folder.

---

## 6. Verify the Connection

Start the development server:
```bash
npm run dev
# or
bun run dev
```

Open the application in your browser. The Supabase client will automatically initialize using the environment variables in `.env` and connect to your newly created database.
