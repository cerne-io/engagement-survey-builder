import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface TelemetrySummary {
  is_likely_pasted: boolean;
}

interface SubmitSurveyPayload {
  survey_id: string;
  public_slug: string;
  answers: unknown;
  turnstile_token?: string;
  telemetry_summary: TelemetrySummary;
}

// Helper function to sanitize string values for PII
function sanitizePiiText(text: string): string {
  if (!text) return text;
  let s = text;
  // Redact SSN pattern: XXX-XX-XXXX
  s = s.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED SSN]');
  // Redact Credit Card pattern (15-digit Amex or 16-digit cards with optional spacing)
  s = s.replace(/\b(?:\d{4}[- ]?){3}\d{4}\b|\b\d{4}[- ]?\d{6}[- ]?\d{5}\b/g, '[REDACTED CARD]');
  // Redact Email pattern
  s = s.replace(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, '[REDACTED EMAIL]');
  // Redact Phone pattern
  s = s.replace(/\b(?:\+?\d{1,3}[- .]?)?\(?\d{3}\)?[- .]?\d{3}[- .]?\d{4}\b/g, '[REDACTED PHONE]');
  return s;
}

// Generic provider interface for future integration (e.g. GPTZero)
async function evaluateAiConfidence(text: string): Promise<number | null> {
  // Stub for now. 
  // TODO: Add real provider fetch, e.g. https://api.gptzero.me/v2/predict/text
  // IMPORTANT: Ensure request headers (IP/User-Agent) are NOT forwarded here.
  return null;
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const payload: SubmitSurveyPayload = await req.json()
    const { survey_id, public_slug, answers, turnstile_token, telemetry_summary } = payload

    // 1. Verify Turnstile
    const turnstileSecretKey = Deno.env.get('TURNSTILE_SECRET_KEY')
    if (turnstileSecretKey && turnstile_token) {
      const formData = new FormData()
      formData.append('secret', turnstileSecretKey)
      formData.append('response', turnstile_token)

      const turnstileRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: formData,
      })
      const turnstileData = await turnstileRes.json()
      if (!turnstileData.success) {
        return new Response(JSON.stringify({ error: 'Turnstile verification failed' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    } else if (turnstileSecretKey && !turnstile_token) {
      return new Response(JSON.stringify({ error: 'Missing Turnstile token' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 2. Evaluate AI Confidence (Privacy-first: no IP/User-Agent forwarded)
    // We aggregate all text answers to evaluate
    let fullNarrativeText = ""
    if (answers && typeof answers === 'object') {
      for (const val of Object.values(answers)) {
        if (typeof val === 'string' && val.length > 100) {
          fullNarrativeText += sanitizePiiText(val) + "\n"
        }
      }
    }

    let ai_confidence_score: number | null = null;
    if (fullNarrativeText.trim().length > 0) {
      ai_confidence_score = await evaluateAiConfidence(fullNarrativeText)
    }

    // Combine UI telemetry heuristics with API score
    const is_flagged_assisted = telemetry_summary?.is_likely_pasted || (ai_confidence_score !== null && ai_confidence_score > 0.8)

    // 3. Insert into Supabase
    // We use the service role key to write to columns restricted from direct client insert 
    // (ai_confidence_score, is_flagged_assisted) while forwarding the client's IP header 
    // for rate-limiting.
    const clientIp = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || '0.0.0.0';
    
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        global: {
          headers: {
            // Cloudflare blocks requests with manually set cf-connecting-ip headers (Error 1000).
            // We extract the true client IP and forward it safely via x-forwarded-for.
            'x-forwarded-for': clientIp,
          },
        },
      }
    )

    const { error } = await supabaseClient
      .from('survey_responses')
      .insert({
        survey_id,
        public_slug,
        answers,
        ai_confidence_score,
        is_flagged_assisted,
      })

    if (error) {
      console.error('Insert error:', error)
      return new Response(JSON.stringify({ error: 'Database insert failed' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (error) {
    console.error('Function error:', error)
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
