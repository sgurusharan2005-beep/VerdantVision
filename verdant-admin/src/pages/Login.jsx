import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Button, Field, Logo, Banner } from '../components/ui';
import { setPassword, passwordProblem } from '../services/settingsService';
import { useToast } from '../context/ToastContext';

export default function Login() {
  const { signIn, notice } = useAuth();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    if (!email.trim() || !pass) return setErr('Enter your email and password.');
    setBusy(true); setErr(null);
    try { await signIn(email, pass); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="login">
      <div className="login-art">
        <div className="login-brand"><Logo size={40} /><span>Verdant<b>Vision</b></span></div>
        <div>
          <p className="kicker light">Admin portal</p>
          <h1>Run the marketplace with confidence.</h1>
          <p>Verify growers, watch every deal and wallet, resolve disputes and tune the rules, with a full audit trail.</p>
        </div>
        <ul className="login-points"><li>🛡️ Photo verification with checklist</li><li>👛 Maker–checker wallet adjustments</li><li>🧾 Ledger reconciliation & exports</li></ul>
      </div>
      <form className="login-form card pad" onSubmit={submit} noValidate>
        <h2>Sign in</h2>
        <p className="muted">Authorised platform staff only.</p>
        {notice && <Banner tone="warn" icon="clock">{notice}</Banner>}
        <Field label="Email" htmlFor="l-email"><input id="l-email" className="input" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} autoFocus /></Field>
        <Field label="Password" htmlFor="l-pass">
          <div className="input-wrap"><input id="l-pass" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={pass} onChange={e => setPass(e.target.value)} />
            <button type="button" className="input-btn" onClick={() => setShow(s => !s)}>{show ? 'Hide' : 'Show'}</button></div>
        </Field>
        {err && <p className="err" role="alert">{err}</p>}
        <Button type="submit" variant="primary" size="lg" loading={busy} icon="lock" className="block">Sign in</Button>
        <details className="demo-creds">
          <summary>Demo accounts (one per role)</summary>
          <table><tbody>
            <tr><td>Super admin</td><td>admin@verdantvision.in</td><td>Admin@123</td></tr>
            <tr><td>Operations</td><td>ops@verdantvision.in</td><td>Ops@12345</td></tr>
            <tr><td>Finance</td><td>finance@verdantvision.in</td><td>Finance@123</td></tr>
            <tr><td>Support</td><td>support@verdantvision.in</td><td>Support@123</td></tr>
          </tbody></table>
          <p className="hint">Change these in Settings → Team before sharing the link.</p>
        </details>
      </form>
    </div>
  );
}

/** Shown when a super admin created/reset this account — the user must pick their own password. */
export function ForcePasswordChange() {
  const { admin, signOut } = useAuth();
  const toast = useToast();
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    const pp = passwordProblem(p1); if (pp) return setErr(pp);
    if (p1 !== p2) return setErr("Passwords don't match.");
    setBusy(true);
    try { await setPassword(admin, admin.email, p1); toast('Password updated'); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="center-screen">
      <form className="card pad narrow" onSubmit={submit}>
        <Logo size={40} />
        <h1 className="mt">Set your password</h1>
        <p className="muted">Welcome, {admin.name}. Choose a new password before continuing.</p>
        <Field label="New password" hint="At least 8 characters with letters and numbers"><input className="input" type="password" autoComplete="new-password" value={p1} onChange={e => setP1(e.target.value)} /></Field>
        <Field label="Confirm password"><input className="input" type="password" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} /></Field>
        {err && <p className="err">{err}</p>}
        <div className="row"><Button type="submit" variant="primary" loading={busy}>Save & continue</Button><Button onClick={() => signOut()}>Sign out</Button></div>
      </form>
    </div>
  );
}
