import React, { useState } from 'react';
import { useDB, useMe, useSettings } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { CATALOG, CATS, METHODS, SLOTS, UNITS } from '../../data/constants';
import { inr, catalogFind, todayISO } from '../../data/store';
import { api } from '../../api/client';
import { getCategoryPhoto, getProducePhoto } from '../../data/produceImages';
import { CameraIcon, SearchIcon, CheckCircleIcon, SproutIcon, ProduceGraphic } from '../common/Icons';

export default function AddProduce() {
  const { refreshDB } = useDB();
  const me = useMe();
  const rules = useSettings();
  const { closeSheet, showToast } = useUI();

  const [step, setStep] = useState(1); // 1: details, 2: verifying, 3: price & slots, 4: done
  const [published, setPublished] = useState(null); // the listing as the server saved it
  // First listing of a new grower waits for photo verification (automatic, or by our team).
  const awaitingReview = published?.status === 'pending';

  // Form state
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedCatalog, setSelectedCatalog] = useState(CATALOG[0]);
  const [customName, setCustomName] = useState(CATALOG[0].name);
  const [photos, setPhotos] = useState([]);
  const [harvestDate, setHarvestDate] = useState(todayISO());
  const [selectedMethods, setSelectedMethods] = useState(['Vermicompost', 'Neem oil spray']);
  const [pesticideFree, setPesticideFree] = useState(true);

  // Step 3 state
  const [price, setPrice] = useState(selectedCatalog.defaultPrice || 50);
  const [qty, setQty] = useState(5);
  const [unit, setUnit] = useState(selectedCatalog.unit || 'kg');
  const [selectedSlots, setSelectedSlots] = useState(['morning', 'evening']);
  const [desc, setDesc] = useState('Fresh terrace harvest, completely pesticide-free.');

  // Verification simulation state
  const [verifyChecks, setVerifyChecks] = useState([
    { title: 'AI Quality & Pest Inspection', done: false, running: true },
    { title: 'Freshness & Harvest Date Validation', done: false, running: false },
    { title: 'Terrace Origin & Geotag Verification', done: false, running: false },
  ]);

  const handleSelectCategory = (catKey) => {
    setSelectedCategory(catKey);
    if (catKey !== 'all' && selectedCatalog.cat !== catKey) {
      const firstInCat = CATALOG.find((item) => item.cat === catKey);
      if (firstInCat) {
        handleSelectCatalog(firstInCat);
      }
    }
  };

  const handleSelectCatalog = (cat) => {
    setSelectedCatalog(cat);
    setCustomName(cat.name);
    setPrice(cat.defaultPrice || 50);
    setUnit(cat.unit);
  };

  const visibleCatalog = selectedCategory === 'all'
    ? CATALOG
    : CATALOG.filter((item) => item.cat === selectedCategory);

  const handlePhotoUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxDim = 720;
          let w = img.width, h = img.height;
          if (w > h && w > maxDim) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else if (h > maxDim) { w = Math.round((w * maxDim) / h); h = maxDim; }
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          setPhotos((prev) => [...prev, dataUrl]);
        };
        img.src = loadEvent.target.result;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemovePhoto = (index) => {
    setPhotos(photos.filter((_, i) => i !== index));
  };

  const toggleMethod = (method) => {
    if (selectedMethods.includes(method)) {
      setSelectedMethods(selectedMethods.filter((m) => m !== method));
    } else {
      setSelectedMethods([...selectedMethods, method]);
    }
  };

  const toggleSlot = (slotId) => {
    if (selectedSlots.includes(slotId)) {
      if (selectedSlots.length === 1) return; // Keep at least one
      setSelectedSlots(selectedSlots.filter((s) => s !== slotId));
    } else {
      setSelectedSlots([...selectedSlots, slotId]);
    }
  };

  const handleStartVerification = (e) => {
    e.preventDefault();
    if (!photos.length) {
      showToast('Add at least one photo of your own harvest', 'error');
      return;
    }
    setStep(2);

    // Simulate verification pipeline
    setTimeout(() => {
      setVerifyChecks((prev) => [
        { ...prev[0], done: true, running: false },
        { ...prev[1], done: false, running: true },
        prev[2],
      ]);
    }, 1200);

    setTimeout(() => {
      setVerifyChecks((prev) => [
        prev[0],
        { ...prev[1], done: true, running: false },
        { ...prev[2], done: false, running: true },
      ]);
    }, 2400);

    setTimeout(() => {
      setVerifyChecks((prev) => [
        prev[0],
        prev[1],
        { ...prev[2], done: true, running: false },
      ]);
      setStep(3);
    }, 3600);
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!me) return;

    try {
      const uploadedImages = await Promise.all(
        photos.map((src) => api.uploadPhotoDataUrl(src).catch(() => src))
      );
      const created = await api.createProduct({
        name: customName.trim(),
        category: selectedCatalog.cat,
        emoji: selectedCatalog.emoji,
        // Common catalogue photo for this crop is shown to buyers first; ours follow.
        catalogSlug: selectedCatalog.slug,
        unit,
        images: uploadedImages,
        price: Number(price),
        qty: Number(qty),
        slots: selectedSlots,
        harvestDate: new Date(harvestDate).getTime() || Date.now(),
        desc: desc.trim(),
        pesticideFree,
        methods: selectedMethods,
      });
      await refreshDB();
      setPublished(created);
      setStep(4);
      showToast(created.status === 'pending'
        ? `${created.name} sent for photo verification`
        : `Published ${created.name} to marketplace!`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not publish listing', 'error');
    }
  };

  return (
    <div className="sheet wide">
      <div className="sheet-grip" />

      <div className="sheet-head">
        <h2>
          {step === 1 && '1. Harvest Details'}
          {step === 2 && '2. AI Freshness & Quality Verification'}
          {step === 3 && '3. Pricing & Pickup Slots'}
          {step === 4 && 'Harvest Listed Successfully!'}
        </h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {step === 1 && (
          <form onSubmit={handleStartVerification}>
            {/* Category Picker with PNG thumbnails */}
            <div style={{ marginBottom: '14px' }}>
              <div className="lbl" style={{ marginBottom: '6px' }}>Select Category:</div>
              <div className="vv-upload-cat-grid">
                {CATS.map((catItem) => (
                  <button
                    key={catItem.id}
                    type="button"
                    className={`vv-upload-cat-card ${selectedCategory === catItem.key ? 'active' : ''}`}
                    onClick={() => handleSelectCategory(catItem.key)}
                  >
                    <img
                      src={getCategoryPhoto(catItem.key)}
                      alt={catItem.name}
                      className="vv-upload-cat-img"
                    />
                    <span>{catItem.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Catalog item picker with PNG thumbnails */}
            <div style={{ marginBottom: '14px' }}>
              <div className="lbl" style={{ marginBottom: '6px' }}>Select Produce Type:</div>
              <div className="chips" style={{ marginBottom: '8px' }}>
                {visibleCatalog.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    className={`chip vv-upload-prod-chip ${selectedCatalog.name === c.name ? 'active' : ''}`}
                    onClick={() => handleSelectCatalog(c)}
                  >
                    <img
                      src={getProducePhoto(c.name, c.cat)}
                      alt={c.name}
                      className="vv-upload-prod-thumb"
                    />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field" style={{ marginBottom: '12px' }}>
              <label className="lbl">Listing Title</label>
              <input
                type="text"
                className="input"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                required
              />
            </div>

            {/* Auto-fetched Studio Front View + Seller Harvest Photos Upload */}
            <div className="vv-front-preview-box">
              <img
                src={getProducePhoto(customName || selectedCatalog.name, selectedCatalog.cat)}
                alt="Auto front view"
                className="vv-front-preview-img"
              />
              <div>
                <div className="vv-front-preview-title">Front View Auto-Fetched</div>
                <div className="vv-front-preview-sub">
                  Our studio PNG represents the front card automatically. Your uploaded terrace photos below appear when buyers swipe inside the product page.
                </div>
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label className="lbl" style={{ marginBottom: '6px', display: 'block' }}>Your Terrace Photos (Swipe Gallery · Up to 4)</label>
              <div className="photo-grid">
                <div className="photo" title="Standard catalogue photo (shown first)" style={{ opacity: 0.9 }}>
                  <img src={getProducePhoto(selectedCatalog.name, selectedCatalog.cat)} alt={`${selectedCatalog.name} catalogue`} />
                  <span style={{ position: 'absolute', left: 4, bottom: 4, fontSize: '10px', fontWeight: 700, background: 'rgba(255,255,255,.9)', borderRadius: 6, padding: '1px 5px' }}>1st · catalogue</span>
                </div>
                {photos.map((src, i) => (
                  <div key={i} className="photo">
                    <img src={src} alt="Uploaded harvest" />
                    <button type="button" onClick={() => handleRemovePhoto(i)}>✕</button>
                  </div>
                ))}
                {photos.length < 4 && (
                  <label className="dropzone">
                    <CameraIcon size={22} color="var(--vv-green-dark)" />
                    <span>Add Photo</span>
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} />
                  </label>
                )}
              </div>
            </div>

            {/* Harvest Date */}
            <div className="field" style={{ marginBottom: '14px' }}>
              <label className="lbl">Harvest Date</label>
              <input
                type="date"
                className="input"
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                required
              />
            </div>

            {/* Organic / Pesticide-free */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', background: 'var(--vv-green-light)', borderRadius: 'var(--r)', marginBottom: '16px' }}>
              <input
                type="checkbox"
                id="pest-free"
                checked={pesticideFree}
                onChange={(e) => setPesticideFree(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--vv-green)' }}
              />
              <label htmlFor="pest-free" style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--vv-green-dark)' }}>
                100% Pesticide-Free & Naturally Grown
              </label>
            </div>

            {/* Growing Methods */}
            <div style={{ marginBottom: '20px' }}>
              <div className="lbl" style={{ marginBottom: '6px' }}>Growing Methods (Select all that apply):</div>
              <div className="chips wrap">
                {METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip ${selectedMethods.includes(m) ? 'active' : ''}`}
                    onClick={() => toggleMethod(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block">
              Verify Produce & Continue →
            </button>
          </form>
        )}

        {step === 2 && (
          <div style={{ padding: '20px 0', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
              <SearchIcon size={44} color="#26A541" />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: '800', marginBottom: '6px' }}>
              Verifying Harvest Quality
            </h3>
            <p style={{ color: 'var(--muted)', fontSize: '13px', marginBottom: '20px' }}>
              Analyzing terrace produce attributes against our organic standards...
            </p>

            <div className="check-list" style={{ maxWidth: '380px', margin: '0 auto 20px', textAlign: 'left' }}>
              {verifyChecks.map((chk, i) => (
                <div key={i} className={`check-row ${chk.done ? 'done' : chk.running ? 'run' : ''}`}>
                  <div className="st" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {chk.done ? <CheckCircleIcon size={16} color="#FFFFFF" /> : chk.running ? <span className="spin" /> : '○'}
                  </div>
                  <span>{chk.title}</span>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setStep(3)}
            >
              Skip verification wait →
            </button>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handlePublish}>
            <div className="banner banner-ok" style={{ marginBottom: '16px' }}>
              ✓ Quality Verified! Set your price and pickup slots for buyers.
            </div>

            {/* Price & Unit */}
            <div className="row" style={{ gap: '10px', marginBottom: '12px' }}>
              <div className="field" style={{ flex: 1 }}>
                <label className="lbl">Price (₹)</label>
                <div className="prefix-input">
                  <span>₹</span>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    className="input"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    required
                  />
                </div>
              </div>

              <div className="field" style={{ flex: 1 }}>
                <label className="lbl">Unit</label>
                <select
                  className="select"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      per {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quantity */}
            <div className="field" style={{ marginBottom: '14px' }}>
              <label className="lbl">Available Stock Quantity ({unit})</label>
              <input
                type="number"
                min="1"
                className="input"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                required
              />
            </div>

            {/* Description */}
            <div className="field" style={{ marginBottom: '14px' }}>
              <label className="lbl">Description & Notes for Buyers</label>
              <textarea
                className="textarea"
                rows={2}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </div>

            {/* Pickup Slots */}
            <div style={{ marginBottom: '16px' }}>
              <div className="lbl" style={{ marginBottom: '6px' }}>Available Handover Slots:</div>
              <div className="chips">
                {SLOTS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`chip ${selectedSlots.includes(s.id) ? 'active' : ''}`}
                    onClick={() => toggleSlot(s.id)}
                  >
                    {s.icon} {s.label} ({s.time})
                  </button>
                ))}
              </div>
            </div>

            {/* Commission notice per SRS */}
            <div className="breakdown" style={{ marginBottom: '20px' }}>
              <div className="line">
                <span>Produce Price:</span>
                <strong>{inr(price)} / {unit}</strong>
              </div>
              <div className="line">
                <span>Platform Commission ({Math.round(rules.COMMISSION * 100)}%):</span>
                <span>{inr(price * rules.COMMISSION)} / {unit}</span>
              </div>
              <div className="line total">
                <span>Estimated Net Earnings per {unit}:</span>
                <span style={{ color: 'var(--vv-green-dark)' }}>{inr(price * (1 - rules.COMMISSION))}</span>
              </div>
              <small style={{ color: 'var(--muted)', fontSize: '11px', marginTop: '4px' }}>
                *Commission is deducted from your seller wallet ONLY after buyer marks received.
              </small>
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
                Publish Listing
              </button>
            </div>
          </form>
        )}

        {step === 4 && (
          <div style={{ textAlign: 'center', padding: '24px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
              <SproutIcon size={56} color="#26A541" />
            </div>
            <h3 style={{ fontSize: '20px', fontWeight: '800', marginBottom: '6px' }}>
              {awaitingReview ? `${customName} submitted for verification` : `${customName} is Live!`}
            </h3>
            <p style={{ color: 'var(--muted)', fontSize: '13.5px', marginBottom: '20px' }}>
              {awaitingReview
                ? "We're checking your photos. You'll get a notification the moment it goes live — usually within a minute."
                : `Your neighbours in ${me?.area || 'Chennai'} can now view and request deals for your harvest.`}
            </p>

            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={closeSheet}
            >
              Done & View Listings
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
