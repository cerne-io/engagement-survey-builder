// Minimal Deno type stubs so the standard TypeScript language server does not
// report "Cannot find name 'Deno'" errors in edge function files.
// These files are executed by the Deno runtime inside Supabase edge functions
// and never compiled by the Vite/Node TypeScript toolchain.

declare namespace Deno {
  /** Retrieve the value of an environment variable. */
  function env(key: string): string | undefined;

  namespace env {
    function get(key: string): string | undefined;
    function set(key: string, value: string): void;
    function remove(key: string): void;
    function toObject(): Record<string, string>;
  }

  interface ServeOptions {
    port?: number;
    hostname?: string;
    onError?: (error: unknown) => Response | Promise<Response>;
    onListen?: (params: { hostname: string; port: number }) => void;
    signal?: AbortSignal;
  }

  interface ServeHandler {
    (request: Request): Response | Promise<Response>;
  }

  function serve(handler: ServeHandler, options?: ServeOptions): void;
}

// Allow `jsr:` and `npm:` specifiers to resolve as `any` so the TS language
// server does not error on Deno-style imports.
declare module "jsr:@supabase/functions-js/edge-runtime.d.ts" {}
declare module "jsr:@supabase/supabase-js@2" {
  export * from "@supabase/supabase-js";
}
