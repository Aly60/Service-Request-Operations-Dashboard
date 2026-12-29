"use client";

import { useState } from "react";
import type { Provider } from "../lib/domain";
import { relativeTime } from "../lib/format";
import { Icon } from "./Icon";

const bounds = { west: 31.20, east: 31.32, south: 30.01, north: 30.10 };
function position(provider: Provider) {
  return {
    left: `${Math.max(4, Math.min(96, (provider.Location.Longitude - bounds.west) / (bounds.east - bounds.west) * 100))}%`,
    top: `${Math.max(6, Math.min(94, (bounds.north - provider.Location.Latitude) / (bounds.north - bounds.south) * 100))}%`,
  };
}

export function ProviderMap({ providers, now, loading, error, retry }: {
  providers: Provider[]; now: number; loading: boolean; error: string | null; retry: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const active = selected ?? providers[0]?.Id;
  const stale = (provider: Provider) => now - Date.parse(provider.LastLocationUpdate) > 90_000;

  return <section id="live-map" className="panel map-panel" aria-labelledby="map-title">
    <div className="panel-heading"><div><p className="eyebrow">Field activity</p><h2 id="map-title">Provider map</h2></div>
      <span className="count-label">{providers.length} providers</span></div>
    {loading ? <p className="state-message" role="status">Loading providers…</p> : error ?
      <div className="inline-error" role="alert">{error} <button className="text-button" onClick={retry}>Retry</button></div> : <>
        <div className="coordinate-map" aria-label="Interactive provider coordinate map">
          <svg className="map-art" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
            <defs><pattern id="map-grid" width="27" height="24" patternUnits="userSpaceOnUse"><path d="M27 0H0V24" fill="none" className="map-grid-line" strokeWidth="1" /></pattern></defs>
            <rect width="400" height="260" fill="url(#map-grid)" className="map-grid" />
            <path d="M-20 195C72 166 102 102 164 96S275 64 420 18" className="map-road-edge" />
            <path d="M-20 195C72 166 102 102 164 96S275 64 420 18" className="map-road" />
            <path d="M38 -20C83 46 136 56 171 121S226 210 302 280M-10 55C85 79 135 137 240 145S330 167 410 220M270 -10C243 55 265 103 319 143S365 221 377 275" className="map-road-edge thin" />
            <path d="M38 -20C83 46 136 56 171 121S226 210 302 280M-10 55C85 79 135 137 240 145S330 167 410 220M270 -10C243 55 265 103 319 143S365 221 377 275" className="map-road thin" />
          </svg>
          <span className="map-caption">Coordinate view</span>
          {providers.map((provider, index) => <button key={provider.Id} className={`map-marker ${active === provider.Id ? "selected" : ""} ${stale(provider) ? "stale" : ""}`}
            style={position(provider)} aria-label={`Select ${provider.Name}`} aria-pressed={active === provider.Id} onClick={() => setSelected(provider.Id)}>{index + 1}</button>)}
        </div>
        <div className="provider-list" aria-label="Providers">
          {providers.map((provider, index) => <button className={`provider-row ${active === provider.Id ? "active" : ""}`} key={provider.Id} onClick={() => setSelected(provider.Id)} aria-pressed={active === provider.Id}>
            <span className="provider-number">{index + 1}</span>
            <span className="provider-info"><strong>{provider.Name}</strong><span>{stale(provider) ? "Stale location" : "Updated"} · {relativeTime(provider.LastLocationUpdate, now)}</span></span>
            <span className={`provider-state ${provider.Status === "Busy" ? "busy" : ""}`}><span />{provider.Status}</span>
          </button>)}
        </div>
        {providers.find(provider => provider.Id === active) && <p className="coordinates" aria-live="polite"><Icon name="pin" />
          {providers.find(provider => provider.Id === active)!.Location.Latitude.toFixed(4)}, {providers.find(provider => provider.Id === active)!.Location.Longitude.toFixed(4)}</p>}
      </>}
  </section>;
}
