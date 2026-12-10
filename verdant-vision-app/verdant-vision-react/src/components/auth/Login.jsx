import React, { useState, useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useDB } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { api, setToken } from '../../api/client';
import { getProducePhoto } from '../../data/produceImages';
import { AlertCircleIcon, InfoIcon } from '../common/Icons';

export default function Login({ onDone }) {
  const { setSession, refreshDB } = useDB();
  const { closeSheet, openSheet, showToast, showOtpIsland } = useUI();
  const sheetRef = useRef(null);

  useLayoutEffect(() => {
    if (!sheetRef.current) return;
    const ctx = gsap.context(() => {
      const leftVegs = sheetRef.current.querySelectorAll('.vv-login-peek.is-left');
      const rightVegs = sheetRef.current.querySelectorAll('.vv-login-peek.is-right');

      gsap.fromTo(
        leftVegs,
        { x: 28, scale: 0.65, opacity: 0 },
        {
          x: 0,
          scale: 1,
          opacity: 1,
          duration: 0.56,
          stagger: 0.08,
          delay: 0.14,
          ease: 'elastic.out(1.2, 0.52)',
          onComplete: () => {
            gsap.to(leftVegs, {
              y: -5,
              rotation: '-=4',
              duration: 1.9,
              stagger: 0.2,
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
            });
          },
        }
      );

      gsap.fromTo(
        rightVegs,
        { x: -28, scale: 0.65, opacity: 0 },
        {
          x: 0,
          scale: 1,
          opacity: 1,
          duration: 0.56,
          stagger: 0.08,
          delay: 0.18,
          ease: 'elastic.out(1.2, 0.52)',
          onComplete: () => {
            gsap.to(rightVegs, {
              y: -5,
              rotation: '+=4',
              duration: 2.1,
              stagger: 0.22,
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
            });
          },
        }
      );
    }, sheetRef);

    return () => ctx.revert();
  }, []);

  const [mobile, setMobile] = useState('');
  const [step, setStep] = useState(1);
  const [demoOtp, setDemoOtp] = useState(''); // only when the server echoes the code (development)
  const [enteredOtp, setEnteredOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSendOtp = async (e) => {
    e.preventDefault();
    const clean = mobile.trim().replace(/\D/g, '');
    if (clean.length !== 10) {
      setErr('Enter a valid 10-digit mobile number');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await api.sendOtp(clean);
      setDemoOtp(res.devCode || '');
      if (res.devCode) {
        showOtpIsland(res.devCode, clean, (code) => setEnteredOtp(code));
      }
      setStep(2);
    } catch (e2) {
      setErr(e2.message || 'Could not send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const clean = mobile.trim().replace(/\D/g, '');
      const res = await api.verifyOtp(clean, enteredOtp.trim());
      if (res.status === 'needs_registration') {
        // The phone is verified now: carry that into sign-up instead of asking for a second OTP.
        showToast('New number — finish creating your account', 'info');
        openSheet('REGISTER', { registrationToken: res.registrationToken, mobile: clean, onDone });
        return;
      }
      setToken(res.session.accessToken);
      setSession({
        userId: res.user.id,
        role: res.user.roles.seller ? 'seller' : 'buyer',
      });
      await refreshDB();
      showToast(`Welcome back, ${res.user.name}!`, 'success');
      if (onDone) onDone();
      closeSheet();
    } catch (e2) {
      setErr(e2.message || 'Invalid code. Check the SMS and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sheet vv-login-sheet" ref={sheetRef}>
      {/* Side-by-Side Peeking Real PNG Veggies (Login Box Only) */}
      <div className="vv-login-peeks" aria-hidden="true">
        <img
          src={getProducePhoto('tomato')}
          alt=""
          className="vv-login-peek is-left peek-l1"
        />
        <img
          src={getProducePhoto('spinach')}
          alt=""
          className="vv-login-peek is-left peek-l2"
        />
        <img
          src={getProducePhoto('brinjal')}
          alt=""
          className="vv-login-peek is-right peek-r1"
        />
        <img
          src={getProducePhoto('chilli')}
          alt=""
          className="vv-login-peek is-right peek-r2"
        />
      </div>

      <div className="vv-login-card-inner">
        <div className="sheet-grip" />

        <div className="sheet-head vv-login-head">
          <div>
            <span className="vv-login-kicker">VERDANT VISION • CHENNAI</span>
            <h2>{step === 1 ? 'Log In to Verdant Vision' : 'Verify OTP'}</h2>
          </div>
          <button type="button" className="close-btn vv-login-close" onClick={closeSheet} aria-label="Close">✕</button>
        </div>

        <div className="sheet-body">
        {step === 1 ? (
          <div>
            <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 14px' }}>
              Sign in with your mobile number. We'll send a one-time code by SMS.
            </p>

            {err && (
              <div className="banner banner-warn" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircleIcon size={14} color="#E03131" /> {err}
              </div>
            )}

            <form onSubmit={handleSendOtp}>
              <div className="field" style={{ marginBottom: '16px' }}>
                <label className="lbl">Mobile Number</label>
                <div className="prefix-input">
                  <span>+91</span>
                  <input
                    type="tel"
                    className="input"
                    placeholder="98400 11001"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    required
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-block">
                Send OTP
              </button>

              <div style={{ textAlign: 'center', marginTop: '16px' }}>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => openSheet('REGISTER')}
                >
                  New to Verdant Vision? Create an account
                </button>
              </div>
            </form>
          </div>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div className="banner banner-info" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <InfoIcon size={16} color="#0284C7" />
              {demoOtp
                ? <span>Demo OTP for <strong>+91 {mobile}</strong>: Use code <strong>{demoOtp}</strong></span>
                : <span>We sent a 4-digit code by SMS to <strong>+91 {mobile}</strong>.</span>}
            </div>

            {err && (
              <div className="banner banner-warn" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircleIcon size={14} color="#E03131" /> {err}
              </div>
            )}

            <div className="field" style={{ marginBottom: '20px' }}>
              <label className="lbl" style={{ textAlign: 'center' }}>Enter 4-Digit Code</label>
              <input
                type="text"
                className="input otp-input"
                maxLength={4}
                autoFocus
                placeholder="••••"
                value={enteredOtp}
                onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>

            <div className="row" style={{ gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: 1 }}
                onClick={() => setStep(1)}
              >
                Back
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ flex: 2 }}
              >
                Verify & Sign In
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
