import React, { useState } from 'react';
import { useDB, useMe } from '../../context/DBContext';
import { useUI, useBackStep } from '../../context/UIContext';
import { AREAS, CATALOG } from '../../data/constants';
import LocationField from '../location/LocationField';
import { api, setToken } from '../../api/client';
import { CartIcon, SproutIcon, AlertCircleIcon, InfoIcon } from '../common/Icons';

/* Sign-up and "add a role".
   • New person: form → OTP by SMS → account created (the server verifies the code).
   • Came from Login with a number that has no account: the phone is already verified, so
     `registrationToken` is passed in and the account is created without a second OTP.
   • Already signed in, adding buyer/seller: no OTP — the session already proves who they are. */
export default function Register({ initialRole = 'buyer', onDone, registrationToken = null, mobile: verifiedMobile = '' }) {
  const { setSession, refreshDB } = useDB();
  const me = useMe();
  const { closeSheet, showToast, showOtpIsland } = useUI();

  const [role, setRole] = useState(initialRole);
  const [step, setStep] = useState(1); // 1: form, 2: OTP
  const [name, setName] = useState(me?.name || '');
  const [mobile, setMobile] = useState(me?.mobile || verifiedMobile || '');
  const [email, setEmail] = useState(me?.email || '');
  const [spot, setSpot] = useState(() => (me?.area ? { name: me.area, lat: me.lat, lng: me.lng } : AREAS.find((a) => a.name === 'Guindy')));
  const [pickingArea, setPickingArea] = useState(false);
  const location = { area: spot.name, lat: spot.lat, lng: spot.lng };
  const [supply, setSupply] = useState([]); // [{ name, qty, unit }]
  const [demoOtp, setDemoOtp] = useState(''); // only when the server echoes the code (development)
  const [enteredOtp, setEnteredOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useBackStep(step === 2, () => setStep(1));

  const handleAddSupply = (catItem) => {
    if (supply.some((s) => s.name === catItem.name)) return;
    setSupply([...supply, { name: catItem.name, qty: 5, unit: catItem.unit }]);
  };

  const handleRemoveSupply = (nameToRemove) => {
    setSupply(supply.filter((s) => s.name !== nameToRemove));
  };

  const handleUpdateSupplyQty = (nameToUpdate, newQty) => {
    setSupply(
      supply.map((s) => (s.name === nameToUpdate ? { ...s, qty: Math.max(1, newQty) } : s))
    );
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setErr('Name is required'); return; }
    if (!/^\d{10}$/.test(mobile.trim())) { setErr('Enter a valid 10-digit mobile number'); return; }
    if (!email.trim() || !email.includes('@')) { setErr('Enter a valid email address'); return; }
    if (role === 'seller' && supply.length === 0) { setErr('Pick at least one produce item you can supply'); return; }

    setBusy(true);
    setErr('');
    try {
      if (me) {
        // Signed in already: adding a role needs no OTP (the server doesn't ask for one either).
        await api.enableRole({ role, name: name.trim(), email: email.trim(), ...location, supply });
        setSession({ role });
        await refreshDB();
        showToast(`Account updated! You are now set up as ${role}.`, 'success');
        if (onDone) onDone();
        closeSheet();
        return;
      }
      if (registrationToken) {
        await finishRegistration(registrationToken); // phone verified in Login
        return;
      }
      const res = await api.sendOtp(mobile.trim());
      setDemoOtp(res.devCode || '');
      if (res.devCode) {
        showOtpIsland(res.devCode, mobile.trim(), (code) => setEnteredOtp(code));
      }
      setStep(2);
    } catch (e2) {
      setErr(e2.message || 'Could not continue');
    } finally {
      setBusy(false);
    }
  };

  const finishRegistration = async (token) => {
    const reg = await api.registerUser({ registrationToken: token, name: name.trim(), email: email.trim(), ...location, role, supply });
    setToken(reg.session.accessToken);
    setSession({ userId: reg.user.id, role });
    await refreshDB();
    showToast(`Welcome to Verdant Vision, ${reg.user.name}!`, 'success');
    if (onDone) onDone();
    closeSheet();
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const ver = await api.verifyOtp(mobile.trim(), enteredOtp.trim());
      if (ver.status === 'signed_in') {
        // This number already has an account: sign in instead of creating a duplicate.
        setToken(ver.session.accessToken);
        setSession({ userId: ver.user.id, role: ver.user.roles?.[role] ? role : (ver.user.roles?.buyer ? 'buyer' : 'seller') });
        await refreshDB();
        showToast(`Welcome back, ${ver.user.name}!`, 'success');
        if (onDone) onDone();
        closeSheet();
      } else {
        await finishRegistration(ver.registrationToken);
      }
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
        <h2>{step === 1 ? (me ? `Add ${role === 'seller' ? 'Seller' : 'Buyer'} Role` : 'Create Account') : 'Verify Mobile'}</h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {step === 1 ? (
          <form onSubmit={handleSendOtp}>
            {/* Role Segment */}
            <div style={{ marginBottom: '16px' }}>
              <div className="lbl" style={{ marginBottom: '6px' }}>I want to:</div>
              <div className="seg">
                <button
                  type="button"
                  className={role === 'buyer' ? 'active' : ''}
                  onClick={() => setRole('buyer')}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                >
                  <CartIcon size={14} /> Buy Fresh Produce
                </button>
                <button
                  type="button"
                  className={role === 'seller' ? 'active' : ''}
                  onClick={() => setRole('seller')}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                >
                  <SproutIcon size={14} /> Sell Terrace Harvest
                </button>
              </div>
            </div>

            {err && (
              <div className="banner banner-warn" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircleIcon size={14} color="#E03131" /> {err}
              </div>
            )}

            <div className="field" style={{ marginBottom: '12px' }}>
              <label className="lbl">Full Name</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Sangeetha Ram"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="field" style={{ marginBottom: '12px' }}>
              <label className="lbl">Mobile Number (SMS verification)</label>
              <div className="prefix-input">
                <span>+91</span>
                <input
                  type="tel"
                  className="input"
                  placeholder="98765 43210"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                  readOnly={!!me || !!registrationToken}
                  required
                />
              </div>
            </div>

            <div className="field" style={{ marginBottom: '12px' }}>
              <label className="lbl">Email Address</label>
              <input
                type="email"
                className="input"
                placeholder="sangeetha@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field" style={{ marginBottom: '16px' }}>
              <label className="lbl">Neighbourhood (Chennai)</label>
              <button
                type="button"
                className="input"
                style={{ textAlign: 'left', cursor: 'pointer' }}
                aria-expanded={pickingArea}
                onClick={() => setPickingArea((v) => !v)}
              >
                {spot.name} ▾
              </button>
              {pickingArea && (
                <div style={{ marginTop: '8px' }}>
                  <LocationField selected={spot.name} onSelect={(p) => { setSpot(p); setPickingArea(false); }} />
                </div>
              )}
            </div>

            {/* Seller supply info */}
            {role === 'seller' && (
              <div style={{ marginBottom: '18px', padding: '14px', background: '#FAFAFA', borderRadius: 'var(--r)', border: '1px solid var(--line-2)' }}>
                <div style={{ fontWeight: '700', fontSize: '13px', marginBottom: '4px' }}>
                  What do you grow on your terrace?
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--muted)', marginBottom: '8px' }}>
                  Tap items to add to your supply capacity profile:
                </div>

                <div className="chips wrap" style={{ marginBottom: '10px' }}>
                  {CATALOG.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      className={`chip ${supply.some((s) => s.name === c.name) ? 'active' : ''}`}
                      onClick={() => handleAddSupply(c)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>

                {supply.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {supply.map((s) => (
                      <div key={s.name} className="row" style={{ justifyContent: 'space-between', background: '#fff', padding: '6px 10px', borderRadius: 'var(--r-sm)', border: '1px solid var(--line-2)' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: '600' }}>{s.name}</span>
                        <div className="row" style={{ gap: '6px' }}>
                          <input
                            type="number"
                            min="1"
                            value={s.qty}
                            onChange={(e) => handleUpdateSupplyQty(s.name, Number(e.target.value))}
                            style={{ width: '50px', padding: '2px 6px', border: '1px solid var(--line)', borderRadius: '4px', textAlign: 'center' }}
                          />
                          <span style={{ fontSize: '12px', color: 'var(--muted)' }}>{s.unit}/week</span>
                          <button type="button" onClick={() => handleRemoveSupply(s.name)} style={{ color: 'var(--danger)', fontSize: '14px' }}>✕</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-block">
              {busy ? 'Please wait…' : me ? `Add ${role} role` : registrationToken ? 'Create account' : 'Continue with OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div className="banner banner-info" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <InfoIcon size={16} color="#0284C7" />
              {demoOtp
                ? <span>Demo OTP sent to <strong>+91 {mobile}</strong>: Use code <strong>{demoOtp}</strong></span>
                : <span>We sent a 4-digit code by SMS to <strong>+91 {mobile}</strong>.</span>}
            </div>

            {err && (
              <div className="banner banner-warn" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircleIcon size={14} color="#E03131" /> {err}
              </div>
            )}

            <div className="field" style={{ marginBottom: '20px' }}>
              <label className="lbl" style={{ textAlign: 'center' }}>Enter 4-Digit Verification Code</label>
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
                Verify & Continue
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
