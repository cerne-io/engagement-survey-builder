import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/hooks/use-toast';
import { Turnstile } from '@/components/Turnstile';
const appUrl = import.meta.env.VITE_APP_URL || window.location.origin;

export default function Auth() {
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>('signin');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [resetTrigger, setResetTrigger] = useState(0);

  useEffect(() => {
    if (!loading && session) navigate('/', { replace: true });
  }, [session, loading, navigate]);

  const triggerReset = () => {
    setCaptchaToken(null);
    setResetTrigger((prev) => prev + 1);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captchaToken) {
      toast({ title: 'Security verification required', description: 'Please complete the CAPTCHA.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    });
    setSubmitting(false);
    if (error) {
      console.error('Sign in error:', error);
      let description = 'Invalid email or password.';
      if (error.message?.includes('Rate limit')) {
        description = 'Too many requests. Please try again later.';
      } else if (error.message?.includes('Email not confirmed')) {
        description = 'Please verify your email address before signing in.';
      }
      toast({ title: 'Sign in failed', description, variant: 'destructive' });
      triggerReset();
      return;
    }
    navigate('/', { replace: true });
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captchaToken) {
      toast({ title: 'Security verification required', description: 'Please complete the CAPTCHA.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${appUrl}/`,
        captchaToken,
      },
    });
    setSubmitting(false);
    if (error) {
      console.error('Sign up error:', error);
      if (error.message?.includes('already registered') || error.message?.includes('User already exists')) {
        toast({ title: 'Welcome!', description: 'Account created.' });
        navigate('/', { replace: true });
        return;
      }
      let description = 'Could not create account. Please try again.';
      if (error.message?.includes('weak') || error.message?.includes('password')) {
        description = 'Password is too weak. Please use a stronger password.';
      } else if (error.message?.includes('Rate limit')) {
        description = 'Too many requests. Please try again later.';
      }
      toast({ title: 'Sign up failed', description, variant: 'destructive' });
      triggerReset();
      return;
    }
    toast({ title: 'Welcome!', description: 'Account created.' });
    navigate('/', { replace: true });
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captchaToken) {
      toast({ title: 'Security verification required', description: 'Please complete the CAPTCHA.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${appUrl}/reset-password`,
      captchaToken,
    });
    setSubmitting(false);
    if (error) {
      console.error('Password reset request error:', error);
      if (error.message?.includes('not found')) {
        toast({ title: 'Check your inbox', description: 'We sent you a password reset link.' });
        setForgotMode(false);
        triggerReset();
        return;
      }
      let description = 'An unexpected error occurred. Please try again.';
      if (error.message?.includes('Rate limit')) {
        description = 'Too many requests. Please try again later.';
      }
      toast({ title: 'Could not send reset email', description, variant: 'destructive' });
      triggerReset();
      return;
    }
    toast({ title: 'Check your inbox', description: 'We sent you a password reset link.' });
    setForgotMode(false);
    triggerReset();
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{forgotMode ? 'Reset your password' : 'Welcome'}</CardTitle>
          <CardDescription>
            {forgotMode
              ? "Enter your email and we'll send you a reset link."
              : 'Sign in or create an account to continue.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {forgotMode ? (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="forgot-email">Email</Label>
                <Input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <Turnstile
                key={`forgot-${resetTrigger}`}
                onVerify={setCaptchaToken}
              />
              <Button type="submit" className="w-full" disabled={!captchaToken || submitting}>
                {submitting ? 'Sending…' : 'Send reset link'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setForgotMode(false);
                  triggerReset();
                }}
              >
                Back to sign in
              </Button>
            </form>
          ) : (
          <Tabs
            value={activeTab}
            onValueChange={(val) => {
              setActiveTab(val as 'signin' | 'signup');
              triggerReset();
            }}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="signin">Sign In</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>
            <TabsContent value="signin">
              <form onSubmit={handleSignIn} className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label htmlFor="signin-email">Email</Label>
                  <Input id="signin-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signin-password">Password</Label>
                  <Input id="signin-password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <Turnstile
                  key={`signin-${resetTrigger}`}
                  onVerify={setCaptchaToken}
                />
                <Button type="submit" className="w-full" disabled={!captchaToken || submitting}>
                  {submitting ? 'Signing in…' : 'Sign In'}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    triggerReset();
                  }}
                  className="text-sm text-muted-foreground hover:text-foreground underline-offset-4 hover:underline w-full text-center"
                >
                  Forgot password?
                </button>
              </form>
            </TabsContent>
            <TabsContent value="signup">
              <form onSubmit={handleSignUp} className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input id="signup-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Password</Label>
                  <Input id="signup-password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <Turnstile
                  key={`signup-${resetTrigger}`}
                  onVerify={setCaptchaToken}
                />
                <Button type="submit" className="w-full" disabled={!captchaToken || submitting}>
                  {submitting ? 'Creating account…' : 'Sign Up'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
          )}
        </CardContent>
      </Card>
    </main>
  );
}