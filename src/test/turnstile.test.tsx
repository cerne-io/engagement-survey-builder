import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { Turnstile } from '@/components/Turnstile';

describe('Turnstile Component', () => {
  beforeEach(() => {
    // Clear global properties
    delete window.turnstile;
    const existingScript = document.getElementById('cloudflare-turnstile-script');
    if (existingScript) {
      existingScript.remove();
    }
  });

  it('should insert the Cloudflare Turnstile script into the document', () => {
    render(<Turnstile onVerify={() => {}} />);
    const script = document.getElementById('cloudflare-turnstile-script') as HTMLScriptElement;
    expect(script).toBeTruthy();
    expect(script.src).toContain('challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
  });

  it('should call turnstile.render when window.turnstile is available', async () => {
    const mockRender = vi.fn().mockReturnValue('mock-widget-id');
    const mockRemove = vi.fn();
    
    window.turnstile = {
      render: mockRender,
      reset: vi.fn(),
      remove: mockRemove,
    };

    const onVerify = vi.fn();
    const { unmount } = render(<Turnstile onVerify={onVerify} siteKey="test-key" />);

    // Wait for the retry loop in the component to trigger checkAndRender
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(mockRender).toHaveBeenCalled();
    const renderConfig = mockRender.mock.calls[0][1];
    expect(renderConfig.sitekey).toBe('test-key');

    // Simulate verification
    renderConfig.callback('mock-token');
    expect(onVerify).toHaveBeenCalledWith('mock-token');

    // Simulate expiration
    renderConfig['expired-callback']?.();
    expect(onVerify).toHaveBeenLastCalledWith(null);

    // Test unmount cleanup
    unmount();
    expect(mockRemove).toHaveBeenCalledWith('mock-widget-id');
  });
});
