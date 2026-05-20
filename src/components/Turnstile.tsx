import { useEffect, useRef } from 'react';

interface TurnstileProps {
  siteKey?: string;
  onVerify: (token: string | null) => void;
  onExpire?: () => void;
  onError?: () => void;
}

declare global {
  interface Window {
    onloadTurnstileCallback?: () => void;
    turnstile?: {
      render: (
        container: string | HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
        }
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export function Turnstile({
  siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY,
  onVerify,
  onExpire,
  onError,
}: TurnstileProps) {
  // Fail fast in development to alert developers of the misconfiguration
  if (!siteKey) {
    console.error("Turnstile site key is missing. Please set VITE_TURNSTILE_SITE_KEY.");
  }
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;

    // Load Turnstile script if not already loaded
    if (!document.getElementById('cloudflare-turnstile-script')) {
      const script = document.createElement('script');
      script.id = 'cloudflare-turnstile-script';
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      document.body.appendChild(script);
    }

    const checkAndRender = () => {
      if (!active) return;
      if (!siteKey) return;
      if (window.turnstile && containerRef.current) {
        try {
          if (widgetIdRef.current) {
            window.turnstile.remove(widgetIdRef.current);
            widgetIdRef.current = null;
          }
          const widgetId = window.turnstile.render(containerRef.current, {
            sitekey: siteKey,
            callback: (token) => {
              if (active) onVerify(token);
            },
            'expired-callback': () => {
              if (active) {
                onVerify(null);
                if (onExpire) onExpire();
              }
            },
            'error-callback': () => {
              if (active) {
                onVerify(null);
                if (onError) onError();
              }
            },
            theme: 'auto',
          });
          widgetIdRef.current = widgetId;
        } catch (e) {
          console.error('Turnstile rendering failed:', e);
        }
      } else {
        setTimeout(checkAndRender, 100);
      }
    };

    checkAndRender();

    return () => {
      active = false;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch (e) {
          // ignore cleanup errors on unmount
        }
      }
    };
  }, [siteKey, onVerify, onExpire, onError]);

  return <div ref={containerRef} className="flex justify-center my-2 min-h-[65px]" />;
}
export default Turnstile;
