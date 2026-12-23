import { useEffect, useState } from "react";
import { MAX_PARALLEL_REVIEWS, PROVIDER_NAME, clampParallel, type Settings } from "../../../shared/types";
import type { Ctx } from "../App";
import { Switch, api } from "../ui";

export function Segmented<T extends string>({ value, items, onChange, label }: { value: T; items: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

/** A number with − and + buttons. The typed value is saved when the field loses focus or Enter is pressed. */
function Stepper({ value, min, max, label, onChange }: { value: number; min: number; max: number; label: string; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (v: number) => {
    const n = Math.min(max, Math.max(min, Math.round(v)));
    setText(String(n));
    if (n !== value) onChange(n);
  };
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="btn small" aria-label="Fewer" disabled={value <= min} onClick={() => commit(value - 1)}>−</button>
      <input
        className="input"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => commit(Number(text) || value)}
        onKeyDown={(e) => e.key === "Enter" && commit(Number(text) || value)}
      />
      <button type="button" className="btn small" aria-label="More" disabled={value >= max} onClick={() => commit(value + 1)}>+</button>
    </div>
  );
}

export function SettingsView({ ctx, onKeys }: { ctx: Ctx; onKeys: () => void }) {
  const { state, attempt, openConnect, toast } = ctx;
  const { claude, settings, accounts } = state;
  const set = (patch: Partial<Settings>) => attempt(() => api().updateSettings(patch));

  return (
    <div className="col">
      <h1 className="page-title">Settings</h1>

      <h2 className="section-title" style={{ marginTop: 24 }}>Claude Code</h2>
      <div className="list">
        <div className="li center">
          <span className="dot" style={{ margin: "0 3px", ...(claude.ok ? {} : { background: "var(--red)" }) }} />
          <div className="li-main">
            <b>{claude.ok ? `Connected with your ${(claude.subscriptionType ?? "").replace(/^./, (c) => c.toUpperCase())} subscription` : "Not ready"}</b>
            <small>{claude.ok ? `Reviews use Claude Code ${claude.version}, already signed in on this computer. No API key is used, and any set on this computer is ignored.` : claude.message}</small>
          </div>
          <div className="li-end">
            <button
              className="btn small"
              onClick={() => attempt(async () => {
                await api().checkClaude();
                toast("Checked Claude Code.");
              })}
            >
              Check again
            </button>
          </div>
        </div>
      </div>

      <h2 className="section-title">Git accounts</h2>
      <div className="list">
        {accounts.map((a) => (
          <div className="li center" key={a.id}>
            <div className="li-main">
              <b>{PROVIDER_NAME[a.provider]}</b>
              <small>{a.host} · {a.username}</small>
              {a.error && <small className="c-red">{a.error}</small>}
            </div>
            <div className="li-end">
              <button className="btn small" onClick={() => attempt(() => api().disconnectAccount(a.id))}>Disconnect</button>
            </div>
          </div>
        ))}
        <button className="li li-btn center" onClick={openConnect}>
          <div className="li-main">
            <b>{accounts.length ? "Add another account" : "Connect an account"}</b>
            <small>GitHub or GitLab, including self-hosted servers. Bitbucket is coming next.</small>
          </div>
          <span className="c-muted">+</span>
        </button>
      </div>

      <h2 className="section-title">Reviews</h2>
      <div className="list">
        <div className="li center">
          <div className="li-main"><b>Start automatically</b><small>Begin as soon as something is assigned to you, while the app is open.</small></div>
          <div className="li-end"><Switch on={settings.autoStart} label="Start automatically" onChange={(autoStart) => set({ autoStart })} /></div>
        </div>
        <div className="li center">
          <div className="li-main"><b>Notify me</b><small>Send a notification when a review is ready.</small></div>
          <div className="li-end"><Switch on={settings.notify} label="Notify me" onChange={(notify) => set({ notify })} /></div>
        </div>
        <div className="li center">
          <div className="li-main">
            <b>Review depth</b>
            <small>{settings.depth === "thorough" ? "All specialists plus double-checking. Uses more of your Claude limit." : "Correctness, security and requirements only, plus double-checking. Uses less of your Claude limit."}</small>
          </div>
          <div className="li-end"><Segmented label="Review depth" value={settings.depth} items={[["quick", "Quick"], ["thorough", "Thorough"]]} onChange={(depth) => set({ depth })} /></div>
        </div>
        <div className="li center">
          <div className="li-main">
            <b>Reviews at the same time</b>
            <small>
              {clampParallel(settings.parallelReviews) === 1
                ? `One at a time, the rest wait their turn. Up to ${MAX_PARALLEL_REVIEWS} can run together.`
                : `Up to ${clampParallel(settings.parallelReviews)} run together. They share your Claude limit with your other Claude Code use, so it runs out sooner.`}
            </small>
          </div>
          <div className="li-end"><Stepper label="Reviews at the same time" value={clampParallel(settings.parallelReviews)} min={1} max={MAX_PARALLEL_REVIEWS} onChange={(parallelReviews) => set({ parallelReviews })} /></div>
        </div>
        <div className="li center">
          <div className="li-main">
            <b>Show all code changes</b>
            <small>{settings.showAllChanges ? "Code changes shows the whole change." : "Code changes shows only the parts with issues found, so you can focus on what needs fixing."}</small>
          </div>
          <div className="li-end"><Switch on={settings.showAllChanges} label="Show all code changes" onChange={(showAllChanges) => set({ showAllChanges })} /></div>
        </div>
      </div>
      <p className="note">Nothing is ever posted until you press Send.</p>

      <h2 className="section-title">Appearance</h2>
      <div className="list">
        <div className="li center">
          <div className="li-main"><b>Theme</b></div>
          <div className="li-end"><Segmented label="Theme" value={settings.theme} items={[["system", "System"], ["light", "Light"], ["dark", "Dark"]]} onChange={(theme) => set({ theme })} /></div>
        </div>
        <button className="li li-btn center" onClick={onKeys}><div className="li-main"><b>Keyboard shortcuts</b></div><span className="c-muted">›</span></button>
      </div>
    </div>
  );
}
