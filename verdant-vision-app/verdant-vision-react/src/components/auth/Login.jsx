import React, { useState } from 'react';
import { useDB } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { initials } from '../../data/store';
import { api, setToken } from '../../api/client';
import { LightningIcon, AlertCircleIcon, InfoIcon } from '../common/Icons';

export default function Login({ onDone }) {
  const { db, setSession, refreshDB } = useDB();
  const { closeSheet, openSheet, showToast, showOtpIsland } = useUI();

  const [mobile, setMobile] = useState('');
  const [step, setStep] = useState(1);
  const [demoOtp, setDemoOtp] = useState(''); // only when the server echoes the code (development)
  const [enteredOtp, setEnteredOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const demoUsers = db.users.filter((u) => u.demo).slice(0, 5);

  const handleQuickLogin = async (user) => {
    setBusy(true);
    setErr('');
    try {
      const res = await api.demoLogin(user.id);
      setToken(res.session.accessToken);
      setSession({
        userId: res.user.id,
        role: res.user.roles.seller ? 'seller' : 'buyer',
      });
      await refreshDB();
      showToast(`Signed in as ${res.user.name} (${res.user.roles.seller ? 'Seller' : 'Buyer'})`, 'success');
      if (onDone) onDone();
      closeSheet();
    } catch (e) {
      setErr(e.message || 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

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
    <div className="sheet">
      <div className="sheet-grip" />

      <div className="sheet-head">
        <h2>{step === 1 ? 'Log In to Verdant Vision' : 'Verify OTP'}</h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {step === 1 ? (
          <div>
            {/* Quick Demo Switcher */}
            <div style={{ marginBottom: '20px' }}>
              <div className="lbl" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <LightningIcon size={14} color="#D97706" /> 1-Click Demo Profiles:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {demoUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="menu-item"
                    style={{ padding: '8px 12px', border: '1px solid var(--line-2)', borderRadius: 'var(--r)' }}
                    onClick={() => handleQuickLogin(u)}
                  >
                    <div className={`avatar ${u.roles.seller ? 'blue' : 'sun'}`} style={{ width: '32px', height: '32px', fontSize: '12px' }}>
                      {initials(u.name)}
                    </div>
                    <div style={{ flex: 1, textAlign: 'left' }}>
                      <div style={{ fontSize: '13px', fontWeight: '700' }}>{u.name}</div>
                      <small className="menu-sub">{u.area} • {u.roles.seller ? 'Seller' : 'Buyer'}</small>
                    </div>
                    <span className="badge badge-outline" style={{ fontSize: '11px' }}>
                      Sign In →
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ textAlign: 'center', margin: '14px 0', color: 'var(--muted)', fontSize: '12px', position: 'relative' }}>
              <span style={{ background: '#fff', padding: '0 8px', position: 'relative', zIndex: 1 }}>OR ENTER MOBILE NUMBER</span>
              <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: '1px', background: 'var(--line)' }} />
            </div>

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
  );
}
