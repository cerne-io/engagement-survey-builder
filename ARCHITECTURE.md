# Engagement Survey Builder Architecture

This document outlines the core architectural patterns and technical decisions used in the Engagement Survey Builder. It is intended for developers and contributors who wish to understand the system's design and data flow.

## 1. Data Fetching & State Management

The platform incorporates **TanStack Query** (formerly React Query) as its data fetching and state management provider. 

### Why TanStack Query?
- **Automatic Caching**: Reduces redundant API calls across components.
- **Background Refetching**: Ensures data remains fresh without manual intervention.
- **Improved UX**: Built-in handling for loading and error states.

*Note: As the application grows, components that interact with the backend should utilize `useQuery` and `useMutation` hooks for state management.*

---

## 2. UI & Component Architecture

The frontend is built with **React** and **Vite**, utilizing **TailwindCSS** for styling and **shadcn/ui** for accessible, reusable components.

- **Component Library**: Primitive components (buttons, dialogs, form elements) are built with Radix UI primitives and styled via Tailwind.
- **Forms**: Form state and validation are handled seamlessly using `react-hook-form` in combination with `zod` for robust schema validation.

---

## 3. Backend Integration (Supabase)

The frontend communicates with a Supabase backend through:
1. **Direct Postgrest calls**: For standard CRUD operations on surveys and questions, governed by RLS (Row Level Security).
2. **Edge Functions**: For complex, secure domain logic. Specifically, the `submit-survey` function handles secure processing of incoming survey responses, integrating Turnstile for bot protection.

### Edge Function Conventions
- **CORS**: Standardized headers setup to allow secure cross-origin requests.
- **Security**: Direct inserts to sensitive tables from the client are blocked; all responses must be routed through the Edge Functions.

---

## 4. Security & Privacy

- **RLS (Row Level Security)**: All data access is gated at the database level. For instance, anonymous users can only submit to published surveys via secure functions, while administrators have access to their own projects based on their User ID.
- **Environment Driven**: Sensitive configuration and domain-specific URLs are strictly handled via environment variables and Supabase Vault secrets.

---

For specific installation and deployment guides, please refer to:
- [SELF_HOSTING.md](file:///Users/acuginotti/survey-builder/engagement-survey-builder/SELF_HOSTING.md)
