import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { sendMessage, TEMPLATES, fill, MAX_RECIPIENTS } from '../services/messageService';
import { Modal, Button, Field, Icon, Avatar, Banner } from './ui';

export const TEMPLATE_LABELS = {
  welcome: 'Welcome', firstOrder: 'First order nudge', secondOrder: 'Second order', newHarvest: 'New harvests', thanks: 'Thank you',
  winback: 'Win-back', sellerOnboard: 'Finish verification', sellerFix: 'Fix account', sellerDemand: 'Local demand', sellerThanks: 'Top grower', topUp: 'Top-up reminder', custom: 'Blank'
};

/**
 * Compose one personalised in-app message for one or many customers.
 * Shows exactly what a recipient will see (phone preview, cycle through recipients) before sending.
 */
export default function MessageComposer({ open, onClose, recipients, audience, template = 'custom' }) {
  const { admin, can } = useAuth();
  const toast = useToast();
  const [tpl, setTpl] = useState(template);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [icon, setIcon] = useState('📣');
  const [idx, setIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const bodyRef = useRef(null);
  const list = useMemo(() => (recipients || []).filter(u => u.status !== 'blocked'), [recipients]);
  const skipped = (recipients || []).length - list.length;

  const use = k => { const t = TEMPLATES[k] || TEMPLATES.custom; setTpl(k); setTitle(t.title); setBody(t.body); setIcon(t.icon); };
  useEffect(() => { if (open) { use(template); setIdx(0); setErr(null); setConfirm(false); } }, [open, template]); // eslint-disable-line react-hooks/exhaustive-deps

  const insert = tok => {
    const el = bodyRef.current; if (!el) return setBody(b => b + tok);
    const s = el.selectionStart ?? body.length, e = el.selectionEnd ?? body.length;
    setBody(body.slice(0, s) + tok + body.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + tok.length, s + tok.length); });
  };
  const big = list.length > 25;
  const send = async () => {
    if (big && !confirm) { setConfirm(true); return; }
    setBusy(true); setErr(null);
    try {
      const n = await sendMessage(admin, { userIds: list.map(u => u.id), title, body, icon, audience, template: tpl });
      toast(`Message sent to ${n} ${n === 1 ? 'person' : 'people'}`);
      onClose();
    } catch (e) { setErr(e.message); setConfirm(false); } finally { setBusy(false); }
  };
  const who = list[idx] || list[0];
  if (!can('customers.message')) return null;

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} size="wide" title={<span className="row-tight"><Icon name="send" />Message {audience}</span>}
      footer={<>
        <span className="hint grow">{list.length} recipient{list.length === 1 ? '' : 's'}{skipped ? ` · ${skipped} suspended skipped` : ''} · in-app notification + push alert</span>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="primary" icon="send" loading={busy} onClick={send} disabled={!list.length}>{confirm ? `Yes, send to ${list.length}` : `Send to ${list.length}`}</Button>
      </>}>
      {list.length > MAX_RECIPIENTS && <Banner tone="danger" icon="alert">This audience has {list.length} people. Narrow it to {MAX_RECIPIENTS} or fewer.</Banner>}
      {confirm && <Banner tone="warn" icon="alert">You're about to message <b>{list.length} people</b>. Messages can't be recalled. Click send again to confirm.</Banner>}
      <div className="composer-grid">
        <div>
          <span className="lbl">Start from a template</span>
          <div className="tpl-row">
            {Object.keys(TEMPLATES).map(k => <button type="button" key={k} className={`tpl ${tpl === k ? 'on' : ''}`} onClick={() => use(k)}><span>{TEMPLATES[k].icon}</span>{TEMPLATE_LABELS[k]}</button>)}
          </div>
          <Field label="Title" htmlFor="mc-title"><div className="row-tight nowrap-row">
            <select className="input icon-pick" value={icon} onChange={e => setIcon(e.target.value)} aria-label="Icon">{['📣', '🌿', '💚', '🏆', '🧺', '👋', '🌱', '📈', '🩺', '🧭', '🥇', '⚠️'].map(i => <option key={i}>{i}</option>)}</select>
            <input id="mc-title" className="input" value={title} maxLength={70} onChange={e => setTitle(e.target.value)} placeholder="Short and specific" /></div>
          </Field>
          <Field label="Message" hint={`${body.length}/400`} htmlFor="mc-body">
            <textarea id="mc-body" ref={bodyRef} className="input" rows={5} value={body} maxLength={400} onChange={e => setBody(e.target.value)} placeholder="Write like a neighbour, not a bank." />
          </Field>
          <div className="row-tight"><span className="hint">Personalise:</span>
            <button type="button" className="token" onClick={() => insert('{name}')}>{'{name}'}</button>
            <button type="button" className="token" onClick={() => insert('{area}')}>{'{area}'}</button></div>
          {err && <p className="err mt-s" role="alert">{err}</p>}
        </div>
        <div className="phone-col">
          <span className="lbl">Preview</span>
          <div className="phone">
            <div className="phone-bar"><span>9:41</span><span>Verdant Vision</span></div>
            <div className="notif">
              <span className="notif-ic">{icon}</span>
              <div><b>{fill(title, who) || 'Your title'}</b><p>{fill(body, who) || 'Your message appears here.'}</p><small>now</small></div>
            </div>
          </div>
          {who && <div className="preview-as">
            <Avatar name={who.name} size={26} /><span className="grow"><small className="muted">Previewing as</small><b>{who.name}</b></span>
            {list.length > 1 && <><button type="button" className="icon-btn" aria-label="Previous recipient" onClick={() => setIdx(i => (i - 1 + list.length) % list.length)}><Icon name="back" /></button>
              <button type="button" className="icon-btn" aria-label="Next recipient" onClick={() => setIdx(i => (i + 1) % list.length)}><Icon name="chev" /></button></>}
          </div>}
        </div>
      </div>
    </Modal>
  );
}
