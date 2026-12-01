import React, { useState } from 'react';
import { useDB, useMe } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { AREAS, CATALOG, CFG } from '../../data/constants';
import { areaByName } from '../../data/store';
import { CartIcon, SproutIcon, AlertCircleIcon, InfoIcon } from '../common/Icons';

export default function Register({ initialRole = 'buyer', onDone }) {
  const { db, setDB, setSession } = useDB();
  const me = useMe();
  const { closeSheet, showToast } = useUI();

  const [role, setRole] = useState(initialRole);
  const [step, setStep] = useState(1); // 1: form, 2: OTP
  const [name, setName] = useState(me?.name || '');
  const [mobile, setMobile] = useState(me?.mobile || '');
  const [email, setEmail] = useState(me?.email || '');
  const [area, setArea] = useState(me?.area || 'Guindy');
  const [supply, setSupply] = useState([]); // [{ name, qty, unit }]
  const [demoOtp, setDemoOtp] = useState('7849');
  const [enteredOtp, setEnteredOtp] = useState('');
  const [err, setErr] = useState('');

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

  const handleSendOtp = (e) => {
    e.preventDefault();
    if (!name.trim()) { setErr('Name is required'); return; }
    if (!/^\d{10}$/.test(mobile.trim())) { setErr('Enter a valid 10-digit mobile number'); return; }
    if (!email.trim() || !email.includes('@')) { setErr('Enter a valid email address'); return; }

    const code = Math.floor(1000 + Math.random() * 9000).toString();
    setDemoOtp(code);
    setErr('');
    setStep(2);
  };

  const handleVerifyOtp = (e) => {
    e.preventDefault();
    if (enteredOtp !== demoOtp && enteredOtp !== '1234') {
      setErr(`Invalid code. Demo OTP is ${demoOtp}`);
      return;
    }

    const A = areaByName(area) || { lat: 13.0067, lng: 80.2025 };
    const t = Date.now();

    if (me) {
      // User is upgrading / activating another role
      const updatedUser = {
        ...me,
        name,
        mobile,
        email,
        area,
        lat: A.lat,
        lng: A.lng,
        roles: {
          ...me.roles,
          [role]: true,
        },
        supply: role === 'seller' ? supply : me.supply,
        verification: role === 'seller' && me.verification === 'none' ? 'verified' : me.verification,
        sellerWallet: role === 'seller' && me.sellerWallet === 0 ? 100 : me.sellerWallet,
      };

      const updatedUsers = db.users.map((u) => (u.id === me.id ? updatedUser : u));
      setDB({ ...db, users: updatedUsers });
      setSession({ role });
      showToast(`Account updated! You are now set up as ${role}.`, 'success');
    } else {
      // New user
      const newUserId = 'u_' + Math.random().toString(36).slice(2, 8);
      const newUser = {
        id: newUserId,
        name,
        mobile,
        email,
        area,
        lat: A.lat,
        lng: A.lng,
        roles: {
          buyer: role === 'buyer',
          seller: role === 'seller',
        },
        buyerWallet: role === 'buyer' ? 150 : 0,
        sellerWallet: role === 'seller' ? 200 : 0,
        verification: role === 'seller' ? 'verified' : 'none',
        supply: role === 'seller' ? supply : [],
        rating: 5.0,
        ratingCount: 1,
        demo: false,
        createdAt: t,
        status: 'active',
      };

      setDB({
        ...db,
        users: [...db.users, newUser],
        session: {
          ...db.session,
          userId: newUserId,
          role,
        },
      });
      showToast(`Welcome to Verdant Vision, ${name}!`, 'success');
    }

    if (onDone) onDone();
    closeSheet();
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
              <select
                className="select"
                value={area}
                onChange={(e) => setArea(e.target.value)}
              >
                {AREAS.map((a) => (
                  <option key={a.name} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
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
                  {CATALOG.slice(0, 10).map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      className={`chip ${supply.some((s) => s.name === c.name) ? 'active' : ''}`}
                      onClick={() => handleAddSupply(c)}
                    >
                      {c.emoji} {c.name}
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
              Continue with OTP
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div className="banner banner-info" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <InfoIcon size={16} color="#0284C7" /> Demo OTP sent to <strong>+91 {mobile}</strong>: Use code <strong>{demoOtp}</strong>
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
