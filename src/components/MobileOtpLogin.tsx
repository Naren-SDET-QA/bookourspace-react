import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Check, ChevronRight, Lock, Search, ShieldCheck, Smartphone, UserRound,
} from 'lucide-react';
import BOSOfficialLogo from './BOSOfficialLogo';
import type { AuthoritativeGoogleUser } from '../lib/supabaseClient';
import { completePhoneProfile, requestPhoneOtp, verifyPhoneOtp } from '../lib/supabaseClient';

/**
 * Mobile-number login: phone → 6-digit OTP → (new users) complete profile.
 *
 * Production OTP delivery and verification are owned by Supabase Auth; the
 * local development/test harness returns a simulated code from the server so
 * the same screen can be exercised without an SMS gateway. The screen never
 * offers a privileged role: every account created here is a customer, and the
 * server re-reads the role from PostgreSQL.
 */

type Step = 'phone' | 'code' | 'profile';

interface MobileOtpLoginProps {
  onClose: () => void;
  onAuthenticated: (user: AuthoritativeGoogleUser) => void;
  onGoogleSignIn: () => void;
  onContinueAsGuest: () => void;
}

const BENEFITS = [
  ['Nearby discovery', 'See PGs, classes, stays and services around your location.'],
  ['Saved shortlists', 'Bookmark and compare spaces you like.'],
  ['Verified reviews', 'Read genuine tenant and customer feedback.'],
  ['Direct owner contact', 'Talk to verified owners without middlemen.'],
];

function normalisePhoneInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(-10);
  return digits;
}

function phoneIsValid(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits);
}

export default function MobileOtpLogin({
  onClose, onAuthenticated, onGoogleSignIn, onContinueAsGuest,
}: MobileOtpLoginProps) {
  const [step, setStep] = useState<Step>('phone');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<'local' | 'supabase'>('supabase');
  const [devCode, setDevCode] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [pendingUser, setPendingUser] = useState<AuthoritativeGoogleUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const sendCode = async () => {
    setError('');
    if (!phoneIsValid(phoneDigits)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    setBusy(true);
    try {
      const result = await requestPhoneOtp(`+91${phoneDigits}`);
      if (!result.ok) {
        setError(result.message || 'The code could not be sent. Please try again.');
        return;
      }
      setMode(result.mode);
      setDevCode(result.devCode || '');
      setMaskedPhone(result.phone || `+91 ******${phoneDigits.slice(-4)}`);
      setResendIn(result.retryAfterSeconds || 30);
      setStep('code');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code.');
      return;
    }
    setBusy(true);
    try {
      const result = await verifyPhoneOtp(`+91${phoneDigits}`, code.trim(), { mode });
      if (!result.ok || !result.user) {
        setError(result.message || 'That code is not valid. Request a new one.');
        return;
      }
      if (result.isNewUser || !String(result.user.name || '').trim() || result.user.name.startsWith('BookOurSpace User')) {
        setPendingUser(result.user);
        setFullName('');
        setEmail(String(result.user.email || ''));
        setStep('profile');
        return;
      }
      onAuthenticated(result.user);
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!termsAccepted) {
      setError('Accept the Terms and Privacy Policy to continue.');
      return;
    }
    setBusy(true);
    try {
      const result = await completePhoneProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        termsAccepted: true,
      });
      if (!result.ok || !result.user) {
        setError(result.message || 'Your profile could not be saved. Please try again.');
        return;
      }
      try { localStorage.setItem('bos_whatsapp_updates', whatsappOptIn ? 'on' : 'off'); } catch { /* ignore */ }
      try { localStorage.setItem('bos_phone_verified_v1', '1'); } catch { /* ignore */ }
      onAuthenticated(result.user);
    } finally {
      setBusy(false);
    }
  };

  const stepTitle = step === 'phone' ? 'Welcome Back' : step === 'code' ? 'Verify your number' : 'Complete Your Profile';
  const stepCopy = step === 'phone'
    ? 'Sign in or create your BookOurSpace account with your mobile number.'
    : step === 'code'
      ? `Enter the 6-digit code sent to ${maskedPhone}.`
      : 'Tell us how to address you. You can change this later from your profile.';

  return (
    <div
      className="fixed inset-0 z-[210] flex items-stretch justify-center overflow-y-auto bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-login-title"
      data-testid="mobile-otp-login"
    >
      <div className="relative min-h-[100dvh] w-full max-w-4xl overflow-hidden bg-white shadow-2xl sm:min-h-0 sm:rounded-3xl">
        <div className="grid sm:grid-cols-[1.05fr_0.95fr]">
          <section className="px-5 pb-6 pt-5 sm:px-8 sm:py-8">
            <header className="flex items-center justify-between gap-3">
              <BOSOfficialLogo className="h-8 w-auto" />
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
            </header>

            <div className="mt-6 flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-700 text-white" aria-hidden="true">
              {step === 'profile' ? <UserRound className="h-5 w-5" /> : step === 'code' ? <Lock className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
            </div>
            <h2 id="mobile-login-title" ref={headingRef} tabIndex={-1} className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 outline-none sm:text-[28px]">
              {stepTitle}
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">{stepCopy}</p>

            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">
                {error}
              </p>
            )}

            {step === 'phone' && (
              <form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); void sendCode(); }}>
                <label className="block text-sm font-bold text-slate-800" htmlFor="bos-phone-input">Phone Number</label>
                <div className="flex overflow-hidden rounded-xl border border-slate-300 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-100">
                  <span className="flex items-center gap-1 border-r border-slate-200 bg-slate-50 px-3 text-sm font-bold text-slate-700">+91</span>
                  <input
                    id="bos-phone-input"
                    data-testid="phone-input"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    value={phoneDigits}
                    onChange={(event) => setPhoneDigits(normalisePhoneInput(event.target.value))}
                    placeholder="Enter your phone number"
                    className="min-h-12 w-full px-3 text-base outline-none"
                    aria-describedby="bos-phone-help"
                  />
                </div>
                <p id="bos-phone-help" className="text-xs text-slate-500">Standard SMS rates may apply. We never share your number.</p>
                <button
                  type="submit"
                  data-testid="phone-continue"
                  disabled={busy || !phoneIsValid(phoneDigits)}
                  className="min-h-12 w-full rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Sending code…' : 'Continue'}
                </button>
                <div className="flex items-center gap-3 py-1" aria-hidden="true"><span className="h-px flex-1 bg-slate-200" /><span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">or</span><span className="h-px flex-1 bg-slate-200" /></div>
                <button type="button" onClick={onGoogleSignIn} className="min-h-11 w-full rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-800 hover:bg-slate-50">Continue with Google</button>
                <button type="button" onClick={onContinueAsGuest} className="min-h-10 w-full text-sm font-semibold text-indigo-700 hover:underline">Skip for now — browse as guest</button>
              </form>
            )}

            {step === 'code' && (
              <form className="mt-5 space-y-4" onSubmit={(event) => void verify(event)}>
                <label className="block text-sm font-bold text-slate-800" htmlFor="bos-otp-input">6-digit OTP</label>
                <input
                  id="bos-otp-input"
                  data-testid="otp-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-center text-xl font-black tracking-[0.5em] outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                />
                {devCode && (
                  <p data-testid="otp-dev-code" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                    Local development code: <span className="font-black tracking-widest">{devCode}</span>
                  </p>
                )}
                <button
                  type="submit"
                  data-testid="otp-verify"
                  disabled={busy || code.length !== 6}
                  className="min-h-12 w-full rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Verifying…' : 'Verify and continue'}
                </button>
                <div className="flex items-center justify-between text-sm">
                  <button type="button" onClick={() => { setStep('phone'); setError(''); }} className="font-semibold text-slate-700 hover:underline">Change number</button>
                  <button
                    type="button"
                    onClick={() => void sendCode()}
                    disabled={busy || resendIn > 0}
                    className="font-semibold text-indigo-700 hover:underline disabled:opacity-50"
                  >
                    {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
                  </button>
                </div>
              </form>
            )}

            {step === 'profile' && (
              <form className="mt-5 space-y-4" onSubmit={saveProfile}>
                <label className="block text-sm font-bold text-slate-800">Full Name *
                  <input
                    data-testid="profile-name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    maxLength={100}
                    placeholder="Enter your full name"
                    className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-sm font-normal outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
                <label className="block text-sm font-bold text-slate-800">Email Address
                  <input
                    data-testid="profile-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    maxLength={254}
                    placeholder="Enter your email address"
                    className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-sm font-normal outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" data-testid="profile-whatsapp" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} className="mt-0.5 h-4 w-4 accent-indigo-700" />
                  Receive important updates on WhatsApp
                </label>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" data-testid="profile-terms" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} className="mt-0.5 h-4 w-4 accent-indigo-700" />
                  <span>I agree to BookOurSpace&apos;s <a className="font-semibold text-indigo-700 underline" href="/terms" target="_blank" rel="noreferrer">Terms &amp; Conditions</a>, <a className="font-semibold text-indigo-700 underline" href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> and Cookie Policy</span>
                </label>
                <button
                  type="submit"
                  data-testid="profile-continue"
                  disabled={busy || fullName.trim().length < 2 || !termsAccepted}
                  className="min-h-12 w-full rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Saving…' : 'Continue'}
                </button>
                <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500"><ShieldCheck className="h-3.5 w-3.5" /> Your number is verified; the profile can be edited later.</p>
              </form>
            )}
          </section>

          <aside className="hidden bg-indigo-50/70 px-8 py-8 sm:block" aria-label="Account benefits">
            <h3 className="text-lg font-extrabold text-slate-900">What you can do with your BookOurSpace account</h3>
            <ul className="mt-5 space-y-4">
              {BENEFITS.map(([title, copy]) => (
                <li key={title} className="flex gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-slate-900">{title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-slate-600">{copy}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-8 rounded-2xl border border-indigo-100 bg-white/80 p-4">
              <p className="flex items-center gap-2 text-xs font-bold text-indigo-900"><Search className="h-3.5 w-3.5" /> After sign-in</p>
              <p className="mt-1.5 text-xs leading-5 text-slate-600">Enable location once to see nearby spaces. You can change your city any time.</p>
              <p className="mt-3 flex items-center gap-1 text-xs font-semibold text-slate-500"><ChevronRight className="h-3 w-3" /> Login → enable location → search → profile</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
