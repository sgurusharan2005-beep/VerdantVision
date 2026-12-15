import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { userOf, productVisible } from '../data/selectors';
import { CATEGORIES, HIDE_REASONS } from '../data/constants';
import { setFeatured, hideListings, unhideListings, updateListing, uploadListingImage } from '../services/productService';
import { inr, fmtDate, fmtDateTime, matches, ago, sum } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, DataTable, SearchBox, FilterChips, Button, Chip, ProductCell, ProductStatus, Modal, KV, Banner, UserCell, Lightbox, ConfirmDialog, Field, Icon, useAction } from '../components/ui';
import SavedViews from '../components/SavedViews';
import { useToast } from '../context/ToastContext';

const validateImageFile = (file) => {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type || '')) throw new Error('Only JPEG, PNG, or WebP photos are allowed.');
  if (file.size > 3 * 1024 * 1024) throw new Error(`"${file.name}" exceeds the 3 MB photo limit.`);
  return { preview: URL.createObjectURL(file), file };
};

function ProductPanel({ p, db, onClose, onHide }) {
  const { admin, can } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [lb, setLb] = useState(null);
  const [editing, setEditing] = useState(false);
  const [priceInput, setPriceInput] = useState(p.price ? String(p.price) : '');
  const [qtyInput, setQtyInput] = useState(p.qty != null ? String(p.qty) : '0');
  const [statusInput, setStatusInput] = useState(p.status);
  const [categoryInput, setCategoryInput] = useState(p.category || 'Vegetables');
  const [unitInput, setUnitInput] = useState(p.unit || 'kg');
  const [descInput, setDescInput] = useState(p.desc || '');
  const [draftImages, setDraftImages] = useState(p.images || []);
  const [editNote, setEditNote] = useState('');
  const [editErr, setEditErr] = useState(null);
  const fileRef = useRef(null);
  const canToggleStatus = ['verified', 'live', 'paused', 'soldout'].includes(p.status);

  const revokeDrafts = (list) => {
    (list || []).forEach(x => { if (x && typeof x === 'object' && x.preview) URL.revokeObjectURL(x.preview); });
  };
  useEffect(() => () => revokeDrafts(draftImages), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!editing) {
      revokeDrafts(draftImages);
      setPriceInput(p.price ? String(p.price) : '');
      setQtyInput(p.qty != null ? String(p.qty) : '0');
      setStatusInput(p.status);
      setCategoryInput(p.category || 'Vegetables');
      setUnitInput(p.unit || 'kg');
      setDescInput(p.desc || '');
      setDraftImages(p.images || []);
      setEditNote('');
      setEditErr(null);
    }
  }, [p.id, p.price, p.qty, p.status, p.category, p.unit, p.desc, p.images, editing]);

  const s = userOf(db, p.sellerId);
  const deals = db.deals.filter(d => d.productId === p.id);
  const done = deals.filter(d => d.status === 'received');
  const reports = db.reports.filter(r => r.productId === p.id);

  const startEdit = () => {
    revokeDrafts(draftImages);
    setPriceInput(p.price ? String(p.price) : '');
    setQtyInput(p.qty != null ? String(p.qty) : '0');
    setStatusInput(p.status);
    setCategoryInput(p.category || 'Vegetables');
    setUnitInput(p.unit || 'kg');
    setDescInput(p.desc || '');
    setDraftImages(p.images || []);
    setEditNote('');
    setEditErr(null);
    setEditing(true);
  };

  const onPickFiles = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const slotsLeft = 4 - draftImages.length;
    if (slotsLeft <= 0) { setEditErr('Maximum 4 photos per listing. Remove one first.'); return; }
    try {
      const added = files.slice(0, slotsLeft).map(validateImageFile);
      setDraftImages(prev => [...prev, ...added].slice(0, 4));
      setEditErr(null);
      if (files.length > slotsLeft) toast(`Added ${slotsLeft} photo(s); max 4 photos per listing.`);
    } catch (err) {
      setEditErr(err.message);
    }
  };

  const removeDraftImage = (idx) => {
    setDraftImages(prev => {
      const item = prev[idx];
      if (item && typeof item === 'object' && item.preview) URL.revokeObjectURL(item.preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const draftSignature = (list) => JSON.stringify(list.map(x => (typeof x === 'string' ? x : `__new__:${x.file?.name || ''}`)));

  const saveEdit = async () => {
    setEditErr(null);
    const nextPriceNum = priceInput.trim() === '' ? undefined : Number(priceInput);
    const nextQtyNum = qtyInput.trim() === '' ? undefined : Number(qtyInput);
    const priceChanged = nextPriceNum !== undefined && nextPriceNum !== Number(p.price || 0);
    const qtyChanged = nextQtyNum !== undefined && nextQtyNum !== Number(p.qty || 0);
    const statusChanged = canToggleStatus && ['live', 'paused', 'soldout'].includes(statusInput) && statusInput !== p.status;
    const categoryChanged = categoryInput !== p.category;
    const unitChanged = unitInput.trim() !== (p.unit || '');
    const descChanged = descInput.trim() !== (p.desc || '').trim();
    const imagesChanged = draftSignature(draftImages) !== JSON.stringify(p.images || []);
    if (!priceChanged && !qtyChanged && !statusChanged && !categoryChanged && !unitChanged && !descChanged && !imagesChanged) {
      setEditErr('Change at least one listing field before saving.');
      return;
    }
    if (priceChanged && (!Number.isFinite(nextPriceNum) || nextPriceNum <= 0 || nextPriceNum > 100000)) {
      setEditErr('Enter a valid price between ₹1 and ₹1,00,000.');
      return;
    }
    if (qtyChanged && (!Number.isFinite(nextQtyNum) || nextQtyNum < 0 || nextQtyNum > 100000)) {
      setEditErr('Stock quantity must be between 0 and 1,00,000.');
      return;
    }
    const resultingQty = qtyChanged ? nextQtyNum : Number(p.qty || 0);
    if (statusChanged && statusInput === 'live' && resultingQty <= 0) {
      setEditErr('Set stock above 0 before making a listing live.');
      return;
    }
    if (unitChanged && !unitInput.trim()) {
      setEditErr('Enter a unit (e.g. kg, bunch).');
      return;
    }
    const ok = await exec('edit', async () => {
      const uploadedUrls = imagesChanged
        ? await Promise.all(draftImages.map(entry => (typeof entry === 'string' ? entry : uploadListingImage(admin, entry.file, p.sellerId))))
        : undefined;
      return updateListing(admin, p.id, {
        ...(priceChanged ? { price: nextPriceNum } : {}),
        ...(qtyChanged ? { qty: nextQtyNum } : {}),
        ...(statusChanged ? { status: statusInput } : {}),
        ...(categoryChanged ? { category: categoryInput } : {}),
        ...(unitChanged ? { unit: unitInput.trim() } : {}),
        ...(descChanged ? { desc: descInput.trim() } : {}),
        ...(uploadedUrls !== undefined ? { images: uploadedUrls } : {}),
        ...(p.updatedAt ? { expectedUpdatedAt: p.updatedAt } : {}),
        note: editNote
      });
    }, 'Listing updated');
    if (ok) {
      revokeDrafts(draftImages);
      setEditing(false);
    }
  };

  return (
    <Modal open onClose={onClose} size="wide" title={<span className="row-tight">{p.name} <ProductStatus p={p} />{p.featured && <Chip tone="sun">★ Featured</Chip>}</span>}
      footer={can('products.manage') && (editing ? <>
        <Button onClick={() => setEditing(false)} disabled={pending === 'edit'}>Cancel</Button>
        <Button variant="primary" icon="check" loading={pending === 'edit'} onClick={saveEdit}>Save changes</Button>
      </> : <>
        <Button icon="tag" onClick={startEdit}>Edit listing</Button>
        <Button icon="star" loading={pending === 'feat'} disabled={p.hidden} onClick={() => exec('feat', () => setFeatured(admin, [p.id], !p.featured), p.featured ? 'Removed from featured' : 'Featured: shown first to buyers')}>{p.featured ? 'Unfeature' : 'Feature'}</Button>
        {p.hidden ? <Button variant="primary" icon="eye" loading={pending === 'unhide'} onClick={() => exec('unhide', () => unhideListings(admin, [p.id]), 'Listing visible again')}>Unhide</Button>
          : <Button variant="danger" icon="eyeoff" onClick={() => onHide([p.id])}>Hide listing</Button>}
      </>)}>
      {p.hidden && <Banner tone="danger" icon="eyeoff">Hidden {p.hiddenAt ? ago(p.hiddenAt) : ''}{p.hiddenBy ? ` by ${p.hiddenBy}` : ''}: {p.hiddenReason || 'no reason recorded'}</Banner>}
      {reports.length > 0 && <Banner tone="warn" icon="flag">{reports.length} report(s) about this listing: {reports.map(r => r.reason).join('; ')}. <Link to={`/support?open=${reports[0].id}`}>Open ticket</Link></Banner>}
      {editing ? (
        <div className="card pad mb" style={{ background: 'var(--bg-soft, #f8faf9)', borderColor: 'var(--line, #dbe4de)' }}>
          <div className="grid-2">
            <Field label={`Price (₹ per ${unitInput || p.unit})`} htmlFor="edit-prod-price" hint="Applies to new deal requests; existing deals keep their agreed price.">
              <input id="edit-prod-price" className="input" type="number" min="0.5" max="100000" step="0.5" value={priceInput} onChange={e => setPriceInput(e.target.value)} />
            </Field>
            <Field label={`Stock (${unitInput || p.unit})`} htmlFor="edit-prod-qty" hint="Setting stock to 0 marks live listings as sold out.">
              <input id="edit-prod-qty" className="input" type="number" min="0" max="100000" step="0.5" value={qtyInput} onChange={e => setQtyInput(e.target.value)} />
            </Field>
            <Field label="Category" htmlFor="edit-prod-cat">
              <select id="edit-prod-cat" className="input" value={categoryInput} onChange={e => setCategoryInput(e.target.value)}>
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Unit" htmlFor="edit-prod-unit">
              <input id="edit-prod-unit" className="input" type="text" maxLength={20} value={unitInput} onChange={e => setUnitInput(e.target.value)} />
            </Field>
            {canToggleStatus && (
              <Field label="Listing status" htmlFor="edit-prod-status">
                <select id="edit-prod-status" className="input" value={statusInput} onChange={e => setStatusInput(e.target.value)}>
                  <option value="live">Live (visible to buyers)</option>
                  <option value="paused">Paused</option>
                  <option value="soldout">Sold out</option>
                </select>
              </Field>
            )}
            <Field label="Reason / note for grower (optional)" htmlFor="edit-prod-note" hint="Recorded in the audit trail and sent in the grower's notice.">
              <input id="edit-prod-note" className="input" type="text" maxLength={300} placeholder="e.g. Updated cover photo / price correction" value={editNote} onChange={e => setEditNote(e.target.value)} />
            </Field>
          </div>
          <div className="mt">
            <Field label="Description" htmlFor="edit-prod-desc">
              <textarea id="edit-prod-desc" className="input" rows={2} maxLength={1000} value={descInput} onChange={e => setDescInput(e.target.value)} />
            </Field>
          </div>
          <div className="mt">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="lbl" style={{ margin: 0 }}>Listing photos ({draftImages.length}/4)</span>
              <div>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple style={{ display: 'none' }} onChange={onPickFiles} />
                <Button size="sm" icon="upload" disabled={draftImages.length >= 4 || pending === 'edit'} onClick={() => fileRef.current?.click()}>Upload photo(s)</Button>
              </div>
            </div>
            {draftImages.length ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {draftImages.map((entry, i) => {
                  const src = typeof entry === 'string' ? entry : entry.preview;
                  return (
                    <div key={`${i}-${src.slice(0, 32)}`} style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center', padding: 6, borderRadius: 8, border: '1px solid var(--line, #dbe4de)', background: '#fff' }}>
                      <img src={src} alt={`${p.name} ${i + 1}`} style={{ width: 76, height: 76, objectFit: 'cover', borderRadius: 6 }} />
                      <div className="row-tight">
                        {i === 0 ? <Chip tone="ok">Cover</Chip> : (
                          <Button size="sm" onClick={() => setDraftImages(prev => [prev[i], ...prev.filter((_, idx) => idx !== i)])}>Make cover</Button>
                        )}
                        <Button size="sm" variant="danger" aria-label={`Remove photo ${i + 1}`} onClick={() => removeDraftImage(i)}>Remove</Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="hint">No custom photos — buyers will see the default catalogue stand-in photo until a photo is uploaded.</p>
            )}
          </div>
          {editErr && <p className="err mt" role="alert">{editErr}</p>}
        </div>
      ) : (
        <>
          <div className="photo-row">{p.images?.length ? p.images.map((src, i) => <button type="button" key={i} onClick={() => setLb(i)}><img src={src} alt={`${p.name} ${i + 1}`} /></button>) : <span className="hint">No photos (sample listing).</span>}</div>
          <Lightbox images={p.images || []} index={lb} onClose={() => setLb(null)} />
        </>
      )}
      <div className="grid-2 mt">
        <KV rows={[['Category', p.category], ['Price', p.price ? `${inr(p.price)} / ${p.unit}` : 'Not set'], ['Stock', `${p.qty} ${p.unit}`], ['Harvested', fmtDate(p.harvestDate)],
          ['Pickup slots', (p.slots || []).join(', ') || '—'], ['Methods', (p.methods || []).join(', ') || '—'], ['Traceability ID', p.verifyId || '—'], ['Listed', fmtDateTime(p.createdAt)]]} />
        <div className="stack">
          <div><span className="lbl">Grower</span><UserCell u={s} /></div>
          <KV rows={[['Deals on this listing', deals.length], ['Completed', done.length], ['GMV', inr(sum(done, d => d.amount))], ['Visible to buyers', productVisible(p) ? 'Yes' : 'No']]} />
          {p.desc && <p className="quote">“{p.desc}”</p>}
        </div>
      </div>
      {(p.reviews || []).length > 0 && <><h3 className="mt">Verification history</h3><ul className="mini-list">{p.reviews.slice().reverse().map((r, i) => <li key={i}><span className="grow"><b>{r.outcome.replace('_', ' ')}</b>{r.reason ? ` · ${r.reason}` : ''}{r.note ? ` · ${r.note}` : ''}<small>{r.by} · {fmtDateTime(r.at)}</small></span></li>)}</ul></>}
    </Modal>
  );
}

export default function Products() {
  const db = useDB();
  const { admin, can } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [sp, setSp] = useSearchParams();
  const f = sp.get('f') || 'all', q = sp.get('q') || '', cat = sp.get('cat') || 'all', open = sp.get('open');
  const set = (k, v) => { const n = new URLSearchParams(sp); v && v !== 'all' ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const applyView = params => {
    const n = new URLSearchParams();
    if (params.f && params.f !== 'all') n.set('f', params.f);
    if (params.cat && params.cat !== 'all') n.set('cat', params.cat);
    if (params.q) n.set('q', params.q);
    setSp(n, { replace: true });
    setSel(new Set());
  };
  const [sel, setSel] = useState(new Set());
  const [hideIds, setHideIds] = useState(null);

  const FILTERS = {
    all: () => true, live: productVisible, featured: p => p.featured, review: p => p.status === 'pending', awaiting: p => p.status === 'verified',
    declined: p => p.status === 'declined', lowstock: p => p.status === 'live' && p.qty > 0 && p.qty <= 1, soldout: p => p.status === 'soldout' || (p.status === 'live' && p.qty <= 0),
    paused: p => p.status === 'paused', hidden: p => p.hidden, reported: p => db.reports.some(r => r.productId === p.id && ['open', 'in_progress', 'waiting'].includes(r.status))
  };
  const rows = useMemo(() => db.products.filter(p => (FILTERS[f] || FILTERS.all)(p) && (cat === 'all' || p.category === cat) && matches(q, p.name, p.category, p.verifyId, userOf(db, p.sellerId)?.name, userOf(db, p.sellerId)?.area)), [db, f, q, cat]); // eslint-disable-line
  const n = k => db.products.filter(FILTERS[k]).length;
  const openP = open && db.products.find(p => p.id === open);
  const ids = [...sel].filter(id => rows.some(r => r.id === id));

  const bulk = (key, fn, msg) => exec(key, fn, msg).then(r => r && setSel(new Set()));
  const doExport = () => exportCSV('products', ['ID', 'Product', 'Category', 'Grower', 'Area', 'Price', 'Unit', 'Qty', 'Status', 'Featured', 'Hidden', 'Hidden reason', 'Harvested', 'Traceability ID'],
    rows.map(p => { const s = userOf(db, p.sellerId); return [p.id, p.name, p.category, s?.name, s?.area, p.price, p.unit, p.qty, p.status, !!p.featured, !!p.hidden, p.hiddenReason || '', new Date(p.harvestDate || p.createdAt).toISOString().slice(0, 10), p.verifyId || '']; }));

  return (
    <>
      <PageHead kicker="Catalogue" title="Products & listings" sub="Feature good listings, hide problem ones, and track stock across growers.">
        <Button icon="download" onClick={doExport}>Export CSV</Button>
      </PageHead>
      <SavedViews page="products" current={{ f, q, cat }} onApply={applyView} />
      <div className="toolbar">
        <SearchBox value={q} onChange={v => set('q', v)} placeholder="Product, grower, area, VV-ID…" />
        <select className="input input-sm" value={cat} onChange={e => set('cat', e.target.value)} aria-label="Category"><option value="all">All categories</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
        <FilterChips value={f} onChange={v => { set('f', v); setSel(new Set()); }} options={[
          { v: 'all', l: 'All', n: db.products.length }, { v: 'live', l: 'Live', n: n('live') }, { v: 'featured', l: 'Featured', n: n('featured') },
          { v: 'review', l: 'In review', n: n('review') }, { v: 'awaiting', l: 'Awaiting price', n: n('awaiting') }, { v: 'declined', l: 'Declined', n: n('declined') },
          { v: 'lowstock', l: 'Low stock', n: n('lowstock') }, { v: 'soldout', l: 'Sold out', n: n('soldout') }, { v: 'paused', l: 'Paused', n: n('paused') },
          { v: 'reported', l: 'Reported', n: n('reported') }, { v: 'hidden', l: 'Hidden', n: n('hidden') }]} />
      </div>
      {can('products.manage') && ids.length > 0 && (
        <div className="bulkbar" role="region" aria-label="Bulk actions">
          <b>{ids.length} selected</b>
          <Button size="sm" icon="star" loading={pending === 'bf'} onClick={() => bulk('bf', () => setFeatured(admin, ids, true), c => `${c} listing(s) featured`)}>Feature</Button>
          <Button size="sm" loading={pending === 'bu'} onClick={() => bulk('bu', () => setFeatured(admin, ids, false), 'Removed from featured')}>Unfeature</Button>
          <Button size="sm" icon="eyeoff" variant="danger" onClick={() => setHideIds(ids)}>Hide</Button>
          <Button size="sm" icon="eye" loading={pending === 'bh'} onClick={() => bulk('bh', () => unhideListings(admin, ids), r => `${r} listing(s) visible again`)}>Unhide</Button>
          <button type="button" className="link" onClick={() => setSel(new Set())}>Clear</button>
        </div>
      )}
      <Card pad={false}>
        <DataTable rows={rows} selectable={can('products.manage')} selected={sel} onSelect={setSel} initialSort={{ key: 'listed', dir: 'desc' }}
          columns={[
            { key: 'name', label: 'Product', render: p => <ProductCell p={p} onClick={() => set('open', p.id)} />, sort: p => p.name, defaultDir: 'asc' },
            { key: 'grower', label: 'Grower', render: p => { const s = userOf(db, p.sellerId); return <span>{s?.name || '—'}<small className="block muted">{s?.area}</small></span>; }, sort: p => userOf(db, p.sellerId)?.name || '' },
            { key: 'price', label: 'Price', align: 'right', render: p => (p.price ? <>{inr(p.price)}<small className="muted"> /{p.unit}</small></> : '—'), sort: p => p.price || 0 },
            { key: 'qty', label: 'Stock', align: 'right', render: p => <>{p.qty}{p.status === 'live' && p.qty > 0 && p.qty <= 1 && <Chip tone="warn">low</Chip>}</>, sort: p => p.qty },
            { key: 'status', label: 'Status', render: p => <ProductStatus p={p} />, sort: p => (p.hidden ? 'zz' : p.status) },
            { key: 'listed', label: 'Listed', render: p => fmtDate(p.createdAt), sort: p => p.createdAt },
            { key: 'go', label: '', render: p => <Button size="sm" onClick={() => set('open', p.id)}>View<Icon name="chev" /></Button> }
          ]} />
      </Card>
      {openP && <ProductPanel p={openP} db={db} onClose={() => set('open', null)} onHide={setHideIds} />}
      <ConfirmDialog open={!!hideIds} onClose={() => setHideIds(null)} danger title={`Hide ${hideIds?.length || 0} listing(s)?`} confirmLabel="Hide from buyers"
        body="Buyers won't see the listing. The grower is notified with your reason. Open deals are not affected."
        reasonLabel="Reason (sent to the grower)" reasonOptions={HIDE_REASONS}
        onConfirm={async ({ reason, note }) => { const c = await hideListings(admin, hideIds, { reason, note }); toast(`${c} listing(s) hidden`); setSel(new Set()); }} />
    </>
  );
}
