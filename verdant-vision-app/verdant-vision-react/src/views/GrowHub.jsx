import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useDB, useMe } from '../context/DBContext';
import { useUI } from '../context/UIContext';
import { TIPS } from '../data/constants';
import { ago } from '../data/store';
import { api } from '../api/client';
import SketchDraw from '../components/common/SketchDraw';
import {
  SunIcon,
  CloudSunIcon,
  CloudRainIcon,
  SproutIcon,
  MessageCircleIcon,
  PinIcon,
  HeartIcon,
} from '../components/common/Icons';

export default function GrowHub() {
  const { db, refreshDB } = useDB();
  const me = useMe();
  const { showToast } = useUI();
  const listRef = useRef(null);

  const [tab, setTab] = useState('weather'); // 'weather' | 'crops' | 'community'

  // Live Chennai weather from Open-Meteo (free, no key). Nothing is shown until real data
  // arrives — no made-up numbers. null = loading, false = unavailable.
  const [weather, setWeather] = useState(null);
  useEffect(() => {
    // WMO weather codes → our three icons.
    const kind = (code) => (code >= 51 ? 'rain' : code >= 2 ? 'cloud-sun' : 'sun');
    fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=13.0827&longitude=80.2707'
      + '&current=temperature_2m,relative_humidity_2m,weather_code'
      + '&daily=temperature_2m_max,weather_code,precipitation_probability_max&forecast_days=5&timezone=Asia%2FKolkata'
    )
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('weather'))))
      .then((data) => {
        const c = data?.current, d = data?.daily;
        if (!c || !d?.time) throw new Error('weather');
        const t = Math.round(c.temperature_2m);
        setWeather({
          temp: t,
          desc: kind(c.weather_code) === 'rain' ? 'Rain around — hold off watering'
            : t > 33 ? 'Hot & dry — shade terrace crops' : 'Moderate coastal sun',
          humidity: Math.round(c.relative_humidity_2m),
          rain: `${d.precipitation_probability_max?.[0] ?? 0}%`,
          forecast: d.time.map((iso, i) => ({
            day: new Date(`${iso}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short' }),
            temp: Math.round(d.temperature_2m_max[i]),
            type: kind(d.weather_code[i]),
          })),
        });
      })
      .catch(() => setWeather(false));
  }, []);

  // Community posts
  const posts = db.posts || [];
  const [newPostText, setNewPostText] = useState('');

  // Crop reminders
  const crops = db.crops || [];

  // Crisp 2D GSAP stagger entrance when switching tabs
  useLayoutEffect(() => {
    if (!listRef.current) return;
    const ctx = gsap.context(() => {
      const bars = listRef.current.querySelectorAll('.qc-2d-crop-fill');
      if (bars.length) {
        gsap.fromTo(
          bars,
          { scaleX: 0, transformOrigin: 'left center' },
          { scaleX: 1, duration: 0.55, stagger: 0.08, ease: 'power2.out' }
        );
      }
      const cards = listRef.current.querySelectorAll('.qc-2d-card');
      if (cards.length) {
        gsap.fromTo(
          cards,
          { y: 10, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.35, stagger: 0.05, ease: 'power2.out' }
        );
      }
    }, listRef);

    return () => ctx.revert();
  }, [tab]);

  const handleLikePost = async (postId) => {
    try {
      await api.toggleLikePost(postId);
      await refreshDB();
    } catch (e) {
      showToast(e.message || 'Could not like post', 'error');
    }
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!newPostText.trim()) return;
    try {
      await api.createPost(newPostText.trim());
      setNewPostText('');
      await refreshDB();
      showToast('Shared to terrace grower community!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not publish post', 'error');
    }
  };

  const handleAddCrop = async () => {
    const name = prompt('Crop name (e.g. Radish, Brinjal, Mint):');
    if (!name) return;
    try {
      await api.addCrop({ name: name.trim(), daysToHarvest: 60, stage: 'Seedling Germination' });
      await refreshDB();
      showToast(`Added ${name} to your terrace tracker!`, 'success');
    } catch (e) {
      showToast(e.message || 'Could not add crop', 'error');
    }
  };

  return (
    <div className="view-enter qc-2d-page">
      {/* 2D Outlined Editorial Header with Drawn Sprout */}
      <header className="qc-2d-hero-bar">
        <div className="qc-2d-hero-copy">
          <span className="qc-profile-kicker">01 // URBAN TERRACE GUIDE</span>
          <h1 className="qc-rev-title">Verdant Grow Hub</h1>
          <p className="qc-2d-hero-sub">
            Chennai rooftop weather, crop maturity & grower community.
          </p>
        </div>
        <div className="qc-2d-sketch-box">
          <SketchDraw variant="sprout" size={44} />
        </div>
      </header>

      {/* 2D Outlined Segmented Tabs */}
      <div className="qc-2d-seg" role="tablist" style={{ marginBottom: '14px' }}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'weather'}
          className={tab === 'weather' ? 'active' : ''}
          onClick={() => setTab('weather')}
        >
          <SunIcon size={14} color="currentColor" />
          <span>Weather</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'crops'}
          className={tab === 'crops' ? 'active' : ''}
          onClick={() => setTab('crops')}
        >
          <SproutIcon size={14} color="currentColor" />
          <span>Crops ({crops.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'community'}
          className={tab === 'community' ? 'active' : ''}
          onClick={() => setTab('community')}
        >
          <MessageCircleIcon size={14} color="currentColor" />
          <span>Forum ({posts.length})</span>
        </button>
      </div>

      <div ref={listRef}>
        {/* Tab 1: Weather & Tips */}
        {tab === 'weather' && (
          <div>
            {/* 2D Outlined Chennai Weather Panel */}
            <section className="qc-2d-weather qc-2d-card">
              <div className="qc-2d-weather-top">
                <div>
                  <span className="qc-2d-eyebrow">CHENNAI ROOFTOP WEATHER</span>
                  <div className="qc-2d-weather-temp">{weather ? `${weather.temp}°C` : '—'}</div>
                  <div className="qc-2d-weather-desc">
                    {weather ? weather.desc : weather === false ? 'Weather is unavailable right now' : 'Loading live weather…'}
                  </div>
                  {weather && (
                    <div className="qc-2d-weather-meta">
                      Humidity {weather.humidity}% • Rain chance {weather.rain}
                    </div>
                  )}
                </div>
                <div className="qc-2d-weather-icon">
                  <SunIcon size={40} color="#15803D" />
                </div>
              </div>

              <div className="qc-2d-forecast">
                {(weather?.forecast || []).map((f, i) => (
                  <div key={i} className="qc-2d-forecast-day">
                    <span>{f.day}</span>
                    <div className="qc-2d-forecast-ic">
                      {f.type === 'rain' ? (
                        <CloudRainIcon size={16} color="#15803D" />
                      ) : f.type === 'cloud-sun' ? (
                        <CloudSunIcon size={16} color="#15803D" />
                      ) : (
                        <SunIcon size={16} color="#15803D" />
                      )}
                    </div>
                    <strong>{f.temp}°</strong>
                  </div>
                ))}
              </div>
            </section>

            {/* Terrace Farming Advisory */}
            <div className="qc-rev-callout qc-2d-card">
              <div className="qc-rev-callout-head">
                <SunIcon size={15} color="#15803D" />
                <strong>Terrace Care Alert Today</strong>
              </div>
              <p style={{ margin: 0, fontSize: '12.5px', color: '#1E3A2A', lineHeight: 1.45 }}>
                High coastal afternoon warmth. Water grow bags early morning or after 5:30 PM and keep 50% shade nets secured.
              </p>
            </div>

            {/* Farming Tips */}
            <div className="qc-profile-section-lbl">02 // ROOFTOP BEST PRACTICES</div>
            <div className="qc-2d-stack">
              {TIPS.map((tip, idx) => (
                <div key={idx} className="qc-2d-card qc-2d-tip">
                  <div className="qc-pmenu-ic">
                    <SproutIcon size={18} color="#15803D" />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong className="qc-2d-card-title">{tip.title}</strong>
                    <p className="qc-2d-card-desc">{tip.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 2: Crop Tracker */}
        {tab === 'crops' && (
          <div>
            <div className="qc-seller-list-head">
              <div>
                <h3 className="qc-seller-list-title">Rooftop Sowing Tracker</h3>
                <div style={{ fontSize: '11.5px', color: '#4B6354' }}>
                  Track crop stages & harvest windows
                </div>
              </div>
              <button type="button" className="qc-2d-sm-btn" onClick={handleAddCrop}>
                + Add Crop
              </button>
            </div>

            <div className="qc-2d-stack">
              {crops.map((c) => {
                const pct = Math.min(100, Math.round((c.sownAgo / c.daysToHarvest) * 100));
                return (
                  <div key={c.id} className="qc-2d-card">
                    <div className="qc-rev-crop-row">
                      <strong className="qc-2d-card-title">{c.name}</strong>
                      <span className="qc-pbadge area">{c.stage}</span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#4B6354', margin: '4px 0 8px' }}>
                      Day {c.sownAgo} of ~{c.daysToHarvest} days to harvest ({pct}%)
                    </div>
                    <div className="qc-rev-crop-track">
                      <div className="qc-rev-crop-fill qc-2d-crop-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Community Discussions */}
        {tab === 'community' && (
          <div>
            <div className="qc-2d-card" style={{ marginBottom: '12px' }}>
              <strong className="qc-2d-card-title" style={{ marginBottom: '8px', display: 'block' }}>
                Share with Chennai Rooftop Growers
              </strong>
              <form onSubmit={handleCreatePost}>
                <textarea
                  className="textarea qc-2d-input"
                  rows={2}
                  placeholder="Ask a question, share a harvest milestone or organic tip..."
                  value={newPostText}
                  onChange={(e) => setNewPostText(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                  <button type="submit" className="qc-2d-sm-btn primary">
                    Post Update →
                  </button>
                </div>
              </form>
            </div>

            <div className="qc-2d-stack">
              {posts.map((p) => (
                <div key={p.id} className="qc-2d-card">
                  <div className="row" style={{ gap: '9px', marginBottom: '8px' }}>
                    <div className="qc-2d-avatar-sm">{p.author[0]}</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <strong className="qc-2d-card-title">{p.author}</strong>
                      <div style={{ fontSize: '11px', color: '#4B6354', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <PinIcon size={11} color="#15803D" /> {p.area} • {ago(p.at)}
                      </div>
                    </div>
                  </div>
                  <p style={{ fontSize: '13px', color: '#0F291A', lineHeight: 1.45, margin: '0 0 10px' }}>
                    {p.text}
                  </p>
                  <div className="qc-2d-post-foot">
                    <button
                      type="button"
                      className="qc-2d-like-btn"
                      onClick={() => handleLikePost(p.id)}
                    >
                      <HeartIcon size={14} filled={p.liked} color={p.liked ? '#15803D' : '#64748B'} />
                      <span>
                        {p.likes} {p.likes === 1 ? 'Like' : 'Likes'}
                      </span>
                    </button>
                    <span style={{ fontSize: '11px', color: '#4B6354' }}>Chennai Terrace Community</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
