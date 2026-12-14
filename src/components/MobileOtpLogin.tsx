import React, { useEffect, useRef, useState } from 'react';
import type { AuthoritativeGoogleUser } from '../lib/supabaseClient';
import { requestPhoneOtp, verifyPhoneOtp } from '../lib/supabaseClient';
import { LOGIN_BRANDING_DEFAULTS, type LoginBrandingConfig } from '../lib/loginBranding';
import { fetchPublishedLoginBranding } from '../lib/loginBrandingClient';

/**
 * Pixel-matched BookOurSpace mobile login screen (reference supplied 2026-12-14).
 *
 * Identity authority stays unchanged: Supabase Auth owns the OTP delivery and
 * verification, the server exchanges it for the application session and re-reads
 * the trusted role from PostgreSQL. The screen intentionally contains only the
 * mobile-number login controls from the reference — no role selection, Google,
 * email or guest controls.
 *
 * The decorative logo/tagline/India skyline is the supplied reference artwork
 * cropped below the status bar (public/assets/brand/bos-login-top.webp); the
 * card, input and waves are rendered with HTML/CSS/SVG so they remain live.
 */

type Step = 'phone' | 'code';

interface MobileOtpLoginProps {
  onClose: () => void;
  onAuthenticated: (user: AuthoritativeGoogleUser) => void;
}

const PHONE_PATTERN = /^[6-9]\d{9}$/;

function digitsOf(value: string): string {
  return String(value || '').replace(/\D/g, '').slice(-10);
}

function ShieldIcon() {
  return (
    <svg className="bos-login-shield" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12 2.1 4.5 5v6.1c0 5 3.2 9.5 7.5 10.8 4.3-1.3 7.5-5.8 7.5-10.8V5L12 2.1Z"
      />
      <path
        d="m8.4 12.1 2.4 2.4 4.8-5"
        fill="none"
        stroke="#1668d8"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IndiaFlag() {
  return (
    <svg className="bos-login-flag" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="bos-login-flag-clip">
          <circle cx="15" cy="15" r="14" />
        </clipPath>
      </defs>
      <g clipPath="url(#bos-login-flag-clip)">
        <rect x="1" y="1" width="28" height="9.4" fill="#f97316" />
        <rect x="1" y="10.4" width="28" height="9.2" fill="#ffffff" />
        <rect x="1" y="19.6" width="28" height="9.4" fill="#15803d" />
        <circle cx="15" cy="15" r="3.1" fill="none" stroke="#1d4ed8" strokeWidth="0.9" />
        <circle cx="15" cy="15" r="0.8" fill="#1d4ed8" />
      </g>
      <circle cx="15" cy="15" r="14" fill="none" stroke="#d7e3f1" strokeWidth="1" />
    </svg>
  );
}

export default function MobileOtpLogin({ onClose, onAuthenticated }: MobileOtpLoginProps) {
  const [step, setStep] = useState<Step>('phone');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<'local' | 'supabase'>('supabase');
  const [devCode, setDevCode] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const codeRef = useRef<HTMLInputElement | null>(null);
  const [branding, setBranding] = useState<LoginBrandingConfig>({ ...LOGIN_BRANDING_DEFAULTS });

  useEffect(() => {
    phoneRef.current?.focus({ preventScroll: true });
  }, []);

  // Published branding is remote configuration; it never blocks login and the
  // built-in pixel-matched default is used until/unless it loads.
  useEffect(() => {
    let cancelled = false;
    fetchPublishedLoginBranding()
      .then(({ config }) => { if (!cancelled) setBranding(config); })
      .catch(() => { /* defaults stay in place */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const sendCode = async () => {
    setError('');
    if (!PHONE_PATTERN.test(phoneDigits)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    setBusy(true);
    try {
      const result = await requestPhoneOtp(`+91${phoneDigits}`);
      if (!result.ok) {
        setError(result.message || 'The OTP could not be sent. Please try again.');
        return;
      }
      setMode(result.mode);
      setDevCode(result.devCode || '');
      setMaskedPhone(result.phone || `+91 ••••••${phoneDigits.slice(-4)}`);
      setResendIn(result.retryAfterSeconds || 30);
      setCode('');
      setStep('code');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit OTP.');
      return;
    }
    setBusy(true);
    try {
      const result = await verifyPhoneOtp(`+91${phoneDigits}`, code.trim(), { mode });
      if (!result.ok || !result.user) {
        setError(result.message || 'That OTP is not valid. Request a new one.');
        return;
      }
      // The server session is now stored and the trusted role was returned by
      // the backend; hand off to the existing role-based routing.
      onAuthenticated(result.user);
    } finally {
      setBusy(false);
    }
  };

  const variantLogo = branding.logoVariant === 'dark' ? branding.logoDarkUrl : branding.logoLightUrl;
  const customLogo = variantLogo || (branding.logoVariant === 'dark' ? branding.logoLightUrl : branding.logoDarkUrl);
  const hasCustomLogo = Boolean(customLogo);
  const usesDefaultArtwork = branding.topArtworkUrl === LOGIN_BRANDING_DEFAULTS.topArtworkUrl;
  const topArtwork = hasCustomLogo && usesDefaultArtwork ? branding.skylineUrl : branding.topArtworkUrl;
  const brandVars = {
    '--login-bg-start': branding.backgroundColorStart,
    '--login-bg-mid': branding.backgroundColorMid,
    '--login-bg-end': branding.backgroundColorEnd,
    '--login-btn-start': branding.buttonColorStart,
    '--login-btn-end': branding.buttonColorEnd,
    ...(branding.backgroundImageUrl ? { backgroundImage: `url("${branding.backgroundImageUrl}")` } : {}),
  } as React.CSSProperties;

  return (
    <div
      className="bos-login-screen"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bos-login-title"
      data-testid="mobile-otp-login"
      style={brandVars}
    >
      <style>{`
        .bos-login-screen {
          --u: min(1px, 0.150602vw);
          position: fixed;
          inset: 0;
          z-index: 210;
          overflow-x: hidden;
          overflow-y: auto;
          padding-top: env(safe-area-inset-top, 0px);
          background:
            linear-gradient(180deg, var(--login-bg-start, #eef8ff) 0%, #f8fdff 28%, var(--login-bg-mid, #e9f6ff) 52%, var(--login-bg-mid, #e6f4ff) 72%, var(--login-bg-mid, #e2f1fe) 82%, var(--login-bg-end, #dceeff) 92%, var(--login-bg-end, #d7ecff) 100%);
          color: #0b1c58;
          font-family: 'Plus Jakarta Sans', Inter, Roboto, Arial, sans-serif;
          -webkit-font-smoothing: antialiased;
        }
        .bos-login-stage {
          position: relative;
          width: calc(664 * var(--u));
          min-height: 100dvh;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .bos-login-back {
          position: absolute;
          top: 0;
          left: 0;
          z-index: 4;
          width: calc(54 * var(--u));
          height: calc(54 * var(--u));
          opacity: 0;
          border: 0;
          background: transparent;
          cursor: pointer;
        }
        .bos-login-back:focus-visible {
          opacity: 1;
          outline: 2px solid #1668d8;
          outline-offset: -8px;
          border-radius: 999px;
        }
        .bos-login-top {
          display: block;
          width: 100%;
          height: auto;
          user-select: none;
          -webkit-user-drag: none;
          pointer-events: none;
        }
        .bos-login-card {
          position: relative;
          z-index: 2;
          width: calc(594 * var(--u));
          margin: 0 auto 0 calc(31 * var(--u));
          padding: calc(38 * var(--u)) calc(27 * var(--u)) calc(58 * var(--u));
          border-radius: calc(40 * var(--u));
          background: #ffffff;
          box-shadow:
            0 calc(20 * var(--u)) calc(52 * var(--u)) rgba(26, 74, 132, 0.16),
            0 calc(2 * var(--u)) calc(6 * var(--u)) rgba(26, 74, 132, 0.05);
          box-sizing: border-box;
        }
        .bos-login-title {
          margin: 0;
          text-align: center;
          font-size: calc(34.5 * var(--u));
          line-height: 1.15;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: #0a1b5e;
        }
        .bos-login-subtitle {
          margin: calc(8 * var(--u)) 0 0;
          text-align: center;
          font-size: calc(23 * var(--u));
          line-height: 1.2;
          font-weight: 600;
          color: #52627b;
        }
        .bos-login-form {
          margin: calc(50 * var(--u)) 0 0;
        }
        .bos-login-input-shell {
          display: flex;
          align-items: center;
          gap: calc(12 * var(--u));
          height: calc(66 * var(--u));
          padding: 0 calc(18 * var(--u));
          border: max(1px, calc(1.5 * var(--u))) solid #c9ddf2;
          border-radius: 999px;
          background: #ffffff;
          box-sizing: border-box;
        }
        .bos-login-input-shell:focus-within {
          border-color: #2f86ea;
          box-shadow: 0 0 calc(5 * var(--u)) rgba(47, 134, 234, 0.18);
        }
        .bos-login-flag {
          flex: none;
          width: calc(30 * var(--u));
          height: calc(30 * var(--u));
        }
        .bos-login-code {
          flex: none;
          font-size: calc(21 * var(--u));
          line-height: 1;
          font-weight: 700;
          color: #15223f;
          letter-spacing: 0.01em;
        }
        .bos-login-chevron {
          flex: none;
          width: calc(14 * var(--u));
          height: calc(14 * var(--u));
          color: #50617a;
        }
        .bos-login-divider {
          flex: none;
          width: 1px;
          height: calc(28 * var(--u));
          background: #d7e2f0;
        }
        .bos-login-input {
          flex: 1;
          min-width: 0;
          height: 100%;
          border: 0;
          outline: none;
          background: transparent;
          font-size: calc(20 * var(--u));
          font-weight: 500;
          color: #15223f;
          letter-spacing: 0.005em;
          padding-left: calc(40 * var(--u));
          font-family: inherit;
        }
        .bos-login-input::placeholder {
          color: #6e7d93;
          opacity: 1;
        }
        .bos-login-otp-input {
          width: 100%;
          height: calc(66 * var(--u));
          border: max(1px, calc(1.5 * var(--u))) solid #c9ddf2;
          border-radius: calc(18 * var(--u));
          outline: none;
          background: #ffffff;
          text-align: center;
          font-size: calc(30 * var(--u));
          font-weight: 800;
          letter-spacing: calc(10 * var(--u));
          color: #0a1b5e;
          font-family: inherit;
          box-sizing: border-box;
        }
        .bos-login-otp-input:focus {
          border-color: #2f86ea;
          box-shadow: 0 0 calc(5 * var(--u)) rgba(47, 134, 234, 0.18);
        }
        .bos-login-button {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: calc(12 * var(--u));
          width: 100%;
          height: calc(73 * var(--u));
          margin-top: calc(32 * var(--u));
          border: 0;
          border-radius: 999px;
          cursor: pointer;
          background: linear-gradient(180deg, var(--login-btn-start, #1685ef) 0%, var(--login-btn-end, #0a5ccc) 100%);
          box-shadow: 0 calc(10 * var(--u)) calc(22 * var(--u)) rgba(10, 92, 204, 0.28);
          color: #ffffff;
          font-size: calc(22 * var(--u));
          font-weight: 700;
          font-family: inherit;
          letter-spacing: 0.005em;
          transition: filter 120ms ease, transform 120ms ease;
        }
        .bos-login-button:hover { filter: brightness(1.04); }
        .bos-login-button:active { transform: translateY(calc(1 * var(--u))); }
        .bos-login-button:disabled { opacity: 0.72; cursor: default; }
        .bos-login-shield {
          flex: none;
          width: calc(28 * var(--u));
          height: calc(28 * var(--u));
          color: #ffffff;
        }
        .bos-login-error {
          min-height: 0;
          margin: calc(16 * var(--u)) 0 0;
          text-align: center;
          font-size: calc(16 * var(--u));
          line-height: 1.3;
          font-weight: 600;
          color: #b91c1c;
        }
        .bos-login-error:empty { display: none; }
        .bos-login-devcode {
          margin: calc(14 * var(--u)) 0 0;
          padding: calc(10 * var(--u)) calc(12 * var(--u));
          border: 1px solid #f5d48a;
          border-radius: calc(10 * var(--u));
          background: #fffaeb;
          text-align: center;
          font-size: calc(14 * var(--u));
          font-weight: 600;
          color: #92400e;
        }
        .bos-login-links {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: calc(18 * var(--u));
          font-size: calc(16 * var(--u));
          font-weight: 600;
        }
        .bos-login-link {
          border: 0;
          background: transparent;
          padding: 0;
          color: #0f5fc4;
          font: inherit;
          font-weight: 600;
          cursor: pointer;
        }
        .bos-login-link:disabled { color: #8a99ad; cursor: default; }
        .bos-login-top-wrap { position: relative; width: 100%; }
        .bos-login-logo-layer {
          position: absolute;
          top: 0;
          display: flex;
          justify-content: center;
          pointer-events: none;
        }
        .bos-login-logo-layer[data-position='left'] { left: calc(28 * var(--u)); justify-content: flex-start; }
        .bos-login-logo-layer[data-position='center'] { left: 50%; transform: translateX(-50%); }
        .bos-login-logo-layer[data-position='right'] { right: calc(28 * var(--u)); justify-content: flex-end; }
        .bos-login-logo-layer img { display: block; width: 100%; height: auto; object-fit: contain; }
        .bos-login-tagline {
          position: absolute;
          left: 8%;
          right: 8%;
          top: calc(270 * var(--u));
          margin: 0;
          text-align: center;
          font-size: calc(21 * var(--u));
          font-weight: 600;
          color: #0b2a6f;
          letter-spacing: 0.01em;
        }
        .bos-login-supporting {
          margin: calc(14 * var(--u)) 0 0;
          text-align: center;
          font-size: calc(15 * var(--u));
          line-height: 1.35;
          font-weight: 500;
          color: #64748b;
        }
        .bos-login-waves {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 1;
          width: 100%;
          height: calc(198 * var(--u));
          pointer-events: none;
        }
        .bos-login-waves svg { display: block; width: 100%; height: 100%; }
        @media (max-width: 360px) {
          .bos-login-stage { min-height: 100dvh; }
        }
        @media (prefers-reduced-motion: reduce) {
          .bos-login-button { transition: none; }
        }
      `}</style>

      <button type="button" className="bos-login-back" aria-label="Back" data-testid="mobile-login-back" onClick={onClose} />

      <div className="bos-login-stage">
        <div className="bos-login-top-wrap">
          {branding.showTopArtwork && (
            <img
              className="bos-login-top"
              src={topArtwork}
              width={664}
              height={509}
              alt="BookOurSpace — Book Stays • Venues • Classes • Movies & More"
              draggable={false}
              decoding="async"
              fetchPriority="high"
            />
          )}
          {branding.showTopArtwork && hasCustomLogo && (
            <div
              className="bos-login-logo-layer"
              data-position={branding.logoPosition}
              style={{
                width: `${branding.logoSize}%`,
                top: `calc(${branding.logoOffsetY} * var(--u))`,
              }}
            >
              <img src={customLogo} alt="BookOurSpace" draggable={false} decoding="async" />
            </div>
          )}
          {branding.showTopArtwork && branding.showTagline && branding.tagline && (
            <p className="bos-login-tagline">{branding.tagline}</p>
          )}
        </div>

        <section className="bos-login-card">
          <h1 id="bos-login-title" className="bos-login-title">
            {step === 'phone' ? branding.heading : 'Verify Mobile Number'}
          </h1>
          {branding.showSubtitle && (
            <p className="bos-login-subtitle">
              {step === 'phone' ? branding.subtitle : `Enter the 6-digit OTP sent to ${maskedPhone}`}
            </p>
          )}

          {step === 'phone' ? (
            <form className="bos-login-form" onSubmit={(event) => { event.preventDefault(); void sendCode(); }}>
              <label htmlFor="bos-login-phone" className="sr-only">Mobile number</label>
              <div className="bos-login-input-shell">
                <IndiaFlag />
                <span className="bos-login-code" aria-hidden="true">+91</span>
                <svg className="bos-login-chevron" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                  <path d="m5 7.5 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="bos-login-divider" aria-hidden="true" />
                <input
                  id="bos-login-phone"
                  ref={phoneRef}
                  className="bos-login-input"
                  data-testid="phone-input"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={phoneDigits}
                  onChange={(event) => setPhoneDigits(digitsOf(event.target.value))}
                  placeholder="Enter Mobile Number"
                  aria-describedby={error ? 'bos-login-error' : undefined}
                />
              </div>
              <button type="submit" className="bos-login-button" data-testid="phone-continue" disabled={busy}>
                {branding.showShieldIcon && <ShieldIcon />}
                <span>{busy ? 'Sending OTP…' : 'Send OTP'}</span>
              </button>
            </form>
          ) : (
            <form className="bos-login-form" onSubmit={(event) => void verify(event)}>
              <label htmlFor="bos-login-otp" className="sr-only">One-time password</label>
              <input
                id="bos-login-otp"
                ref={codeRef}
                className="bos-login-otp-input"
                data-testid="otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter OTP"
                aria-describedby={error ? 'bos-login-error' : undefined}
              />
              <button type="submit" className="bos-login-button" data-testid="otp-verify" disabled={busy || code.length !== 6}>
                {branding.showShieldIcon && <ShieldIcon />}
                <span>{busy ? 'Verifying…' : 'Verify OTP'}</span>
              </button>
              <div className="bos-login-links">
                <button type="button" className="bos-login-link" onClick={() => { setStep('phone'); setError(''); setCode(''); }}>
                  Change number
                </button>
                <button type="button" className="bos-login-link" onClick={() => void sendCode()} disabled={busy || resendIn > 0}>
                  {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
                </button>
              </div>
              {devCode && (
                <p className="bos-login-devcode" data-testid="otp-dev-code">
                  Local development code: <strong>{devCode}</strong>
                </p>
              )}
            </form>
          )}

          <p id="bos-login-error" className="bos-login-error" role="alert" aria-live="polite">{error}</p>
          {branding.showSupportingText && branding.supportingText && (
            <p className="bos-login-supporting">{branding.supportingText}</p>
          )}
        </section>

        <div className="bos-login-waves" aria-hidden="true">
          <svg viewBox="0 0 664 198" preserveAspectRatio="none" focusable="false">
            <defs>
              <linearGradient id="bos-login-wave-mid" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#4aa8f3" />
                <stop offset="1" stopColor="#116fd6" />
              </linearGradient>
              <linearGradient id="bos-login-wave-deep" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#0d5fb8" />
                <stop offset="0.55" stopColor="#084b98" />
                <stop offset="1" stopColor="#073f86" />
              </linearGradient>
            </defs>
            <path
              fill="#a9d9fb"
              opacity="0.95"
              d="M0,58 C130,30 230,92 350,64 C470,36 580,84 664,48 L664,198 L0,198 Z"
            />
            <path
              fill="#5cb4f5"
              opacity="0.9"
              d="M0,82 C120,52 220,112 340,84 C460,56 570,108 664,72 L664,198 L0,198 Z"
            />
            <path
              fill="url(#bos-login-wave-mid)"
              d="M0,110 C140,78 236,138 356,110 C480,82 584,136 664,104 L664,198 L0,198 Z"
            />
            <path
              fill="url(#bos-login-wave-deep)"
              d="M0,142 C150,116 246,166 372,142 C500,118 592,166 664,146 L664,198 L0,198 Z"
            />
            <path
              fill="#ffffff"
              opacity="0.14"
              d="M0,124 C160,100 250,148 376,124 C500,100 590,146 664,124 L664,134 C590,156 500,110 376,134 C250,158 160,110 0,134 Z"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
