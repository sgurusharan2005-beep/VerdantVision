import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDB } from '../data/store';
import { requestAdjustment } from '../services/walletService';
import { inr, round2 } from '../lib/format';
import { Modal, Button, Field, Segmented, Banner } from './ui';
import { useToast } from '../context/ToastContext';

export default function AdjustmentModal({ user, open, onClose }) {
  const { admin } = useAuth();
  const db = useDB();
  const toast = useToast();
  const [wallet, setWallet] = useState('buyer');
  const [dir, setDir] = useState('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setWallet(user.roles.buyer ? 'buyer' : 'seller'); setDir('credit'); setAmount(''); setReason(''); setErr(null); } }, [open, user]);
  const bal = user[wallet + 'Wallet'] || 0;
  const after = round2(bal + (dir === 'debit' ? -1 : 1) * (+amount || 0));
  const dual = db.adminConfig.dualApproval;
  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      await requestAdjustment(admin, { userId: user.id, wallet, direction: dir, amount, reason });
      toast(dual ? 'Request sent for approval' : 'Adjustment applied');
      onClose();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Wallet adjustment · ${user.name}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit}>{dual ? 'Submit for approval' : 'Apply adjustment'}</Button></>}>
      <Banner tone="info">{dual ? 'Maker–checker: a different Finance or Super admin must approve this before the balance changes.' : 'Dual approval is off. Finance and Super admins apply adjustments immediately. Everything is audited.'}</Banner>
      <div className="grid-2">
        <Field label="Wallet"><Segmented label="Wallet" value={wallet} onChange={setWallet} options={[...(user.roles.buyer ? [['buyer', 'Buyer']] : []), ...(user.roles.seller ? [['seller', 'Seller']] : [])]} /></Field>
        <Field label="Direction"><Segmented label="Direction" value={dir} onChange={setDir} options={[['credit', 'Credit +'], ['debit', 'Debit −']]} /></Field>
      </div>
      <Field label="Amount" hint={`Current ${inr(bal)} → after ${inr(after)}${after < 0 ? ' (not allowed)' : ''} · limit ${inr(db.adminConfig.adjustmentLimit)}`}>
        <div className="prefix"><span>₹</span><input className="input" type="number" min="1" step="1" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></div>
      </Field>
      <Field label="Reason (shown to the user)"><textarea className="input" rows={2} maxLength={160} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Top-up failed at gateway, ref UTR 1234…" /></Field>
      {err && <p className="err" role="alert">{err}</p>}
    </Modal>
  );
}
