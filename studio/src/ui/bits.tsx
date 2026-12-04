import type { ComponentChildren } from "preact";

export function Seg<T extends string | number>(props: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div class="seg" role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => (
        <button type="button" role="radio" aria-checked={o.v === props.value} class={o.v === props.value ? "is-on" : ""} onClick={() => props.onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider(props: { label: string; value: number; min: number; max: number; step: number; onInput: (v: number) => void; format?: (v: number) => string }) {
  return (
    <label class="slider">
      <span class="slider__top">
        <span>{props.label}</span>
        <output>{props.format ? props.format(props.value) : props.value}</output>
      </span>
      <input type="range" min={props.min} max={props.max} step={props.step} value={props.value} onInput={(e) => props.onInput(Number((e.target as HTMLInputElement).value))} />
    </label>
  );
}

export function Field(props: { label: string; children: ComponentChildren; hint?: string }) {
  return (
    <div class="field">
      <span class="field__label">{props.label}</span>
      {props.children}
      {props.hint && <span class="field__hint">{props.hint}</span>}
    </div>
  );
}

export const fmt = (t: number) => {
  const s = Math.max(0, t);
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};
export const fmt1 = (t: number) => `${t.toFixed(1).replace(".", ",")} s`;

/** The trail's orange triangle, the app's mark. */
export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 20h18L12 4z" fill="var(--accent)" />
    </svg>
  );
}

const paths: Record<string, string> = {
  back: "M15 5l-7 7 7 7",
  play: "M8 5v14l11-7z",
  pause: "M7 5h4v14H7zM13 5h4v14h-4z",
  plus: "M12 5v14M5 12h14",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  redo: "M4 12a8 8 0 0 1 14-5.3M20 4v5h-5M20 12a8 8 0 0 1-14 5.3M4 20v-5h5",
  left: "M14 6l-6 6 6 6",
  right: "M10 6l6 6-6 6",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  copy: "M8 8h11v11H8zM5 16V5h11",
  share: "M12 3v12M7 8l5-5 5 5M5 14v6h14v-6",
  music: "M9 18a3 3 0 1 1-2-2.8V5l11-2v12a3 3 0 1 1-2-2.8V6.5L9 8z",
  close: "M6 6l12 12M18 6L6 18",
  swap: "M7 7h11l-3-3M17 17H6l3 3",
  style: "M4 20l4-1 11-11-3-3L5 16zM14 6l3 3",
  film: "M4 5h16v14H4zM4 9h16M4 15h16M8 5v14M16 5v14",
};

export function Icon({ name, size = 20 }: { name: keyof typeof paths | string; size?: number }) {
  const filled = name === "play" || name === "pause" || name === "spark";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" class="icon">
      <path d={paths[name] ?? ""} fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
