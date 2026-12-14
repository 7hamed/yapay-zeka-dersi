import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  ShieldCheck,
  ScanLine,
  Folder,
  FolderOpen,
  FileText,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Check,
  ChevronRight,
  RotateCcw,
  LoaderCircle,
  Trophy,
  SlidersHorizontal,
  FolderInput,
  Archive,
  Trash2,
  History,
  Copy,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
const steps = ["Klasör", "Önem puanları", "İşlemler", "Planlar", "Onay"];
const names = {
  greedy: "Greedy",
  hill_climbing: "Hill Climbing",
  simulated_annealing: "Simulated Annealing",
};
const actions = {
  MOVE: "Taşı",
  COMPRESS: "Sıkıştır",
  KEEP: "Koru",
  DELETE: "Sil",
};
const format = (n) => n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
function size(n) {
  let i = 0;
  while (n >= 1024 && i < 4) {
    i++;
    n /= 1024;
  }
  return format(n) + " " + ["B", "KiB", "MiB", "GiB", "TiB"][i];
}
function DriveArt() {
  return (
    <svg className="art" viewBox="0 0 400 240" aria-hidden="true">
      <defs>
        <linearGradient id="face">
          <stop stopColor="#aba6ff" />
          <stop offset=".5" stopColor="#7061ed" />
          <stop offset="1" stopColor="#3923ae" />
        </linearGradient>
        <linearGradient id="top" x2="1" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#a29aff" />
        </linearGradient>
      </defs>
      {[1, 1.35, 1.7, 2.05].map((s) => (
        <path
          key={s}
          transform={"translate(208 170) scale(" + s + ")"}
          d="M-105 0 0-54 105 0 0 54Z"
          fill="none"
          stroke="#dcd6ff"
          opacity=".27"
        />
      ))}
      {[82, 42, 2].map((y) => (
        <g
          key={y}
          transform={"translate(208 " + (y + 71) + ")"}
          stroke="#d9daff"
          strokeWidth="1"
        >
          <path
            fill="url(#face)"
            d="M-95 0v20q0 6 9 10l74 37q12 6 24 0l74-37q9-4 9-10V0Z"
          />
          <path
            fill={y === 2 ? "url(#top)" : "#aaabff"}
            d="M-88-7l76-38q12-6 24 0l76 38q14 7 0 14L12 45q-12 6-24 0L-88 7q-14-7 0-14Z"
          />
          <path
            d="M-77 23l35 17"
            stroke="white"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              cx={55 + i * 10}
              cy={36 - i * 5}
              r="2.7"
              fill="#70ffef"
            />
          ))}
        </g>
      ))}
      <Sparkles
        x="179"
        y="43"
        width="60"
        height="60"
        stroke="#6650db"
        strokeWidth="1.6"
        transform="rotate(22 209 73)"
      />
      {[
        [74, 96],
        [318, 53],
        [339, 153],
        [98, 38],
      ].map(([x, y], i) => (
        <path
          key={x}
          transform={
            "translate(" + x + " " + y + ") scale(" + (i % 2 ? 1.1 : 0.65) + ")"
          }
          fill="white"
          d="M0-14Q1-1 12 0Q1 1 0 14Q-1 1-12 0Q-1-1 0-14"
        />
      ))}
    </svg>
  );
}

async function api(route, body = {}) {
  const res = await fetch("/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
const categories = {
  copy: ["Kopya", "Kopya"],
  temporary: ["Geçici", "Geçici dosya"],
  empty: ["Boş", "Boş dosya"],
  download: ["İndirme", "İndirme"],
  staleDownload: ["Yarım kaldı", "Yarım kalan indirme"],
};

const defaultRule = { field: "latest", amount: "1", unit: "year", score: 3 };
const fields = {
  latest: "Son erişim veya değişiklik",
  accessed: "Son erişim",
  modified: "Son değişiklik",
};
const units = { day: "gün", month: "ay", year: "yıl" };

function timeScores(scan, rule) {
  const result = {};
  if (!rule || !/^[1-9]\d{0,4}$/.test(rule.amount)) return result;
  const cutoff = new Date(scan.scannedAt);
  const count = Number(rule.amount);
  if (rule.unit === "day") cutoff.setDate(cutoff.getDate() - count);
  else {
    // Clamp month-end and leap-day cutoffs to the last day in the target month.
    const day = cutoff.getDate();
    cutoff.setMonth(
      cutoff.getMonth() - (rule.unit === "year" ? 12 : 1) * count,
      1,
    );
    const last = new Date(
      cutoff.getFullYear(),
      cutoff.getMonth() + 1,
      0,
    ).getDate();
    cutoff.setDate(Math.min(day, last));
  }
  scan.nodes.forEach((node, id) => {
    if (node.folder || node.autoZero) return;
    const last =
      rule.field === "latest"
        ? node.accessed &&
          node.modified &&
          Math.max(node.accessed, node.modified)
        : node[rule.field];
    if (last != null && last <= cutoff.getTime()) result[id] = rule.score;
  });
  return result;
}

function TimeRule({ scan, scores, rule, setRule }) {
  const [draft, edit] = useState(rule ?? defaultRule);
  const update = (patch) => edit({ ...draft, ...patch });
  const preview = timeScores(scan, draft);
  const count = Object.keys(preview).filter((id) => scores[id] == null).length;
  const applied = rule && Object.keys(draft).every((k) => draft[k] === rule[k]);
  return (
    <section className="space-y-3 !py-5">
      <h3>
        <History size={19} /> Zamana göre toplu puanlama
      </h3>
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid gap-1 grow text-xs">
          Tarih ölçütü
          <select
            id="time-field"
            className="text-sm"
            value={draft.field}
            onChange={(e) => update({ field: e.target.value })}
          >
            {Object.entries(fields).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-1">
          <label className="text-xs" htmlFor="time-amount">
            En az
          </label>
          <div className="flex gap-2">
            <input
              id="time-amount"
              inputMode="numeric"
              className="w-20"
              maxLength={5}
              value={draft.amount}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              onChange={(e) => {
                if (/^\d*$/.test(e.target.value))
                  update({ amount: e.target.value });
              }}
            />
            <select
              aria-label="Süre birimi"
              value={draft.unit}
              onChange={(e) => update({ unit: e.target.value })}
            >
              {Object.entries(units).map(([key, label]) => (
                <option key={key} value={key}>
                  {label} önce
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="grid grow gap-1 min-w-32 text-xs">
          Önem puanı · {draft.score}/9
          <input
            className="h-11 accent-violet-600 cursor-pointer"
            id="time-score"
            type="range"
            min="1"
            max="9"
            value={draft.score}
            onChange={(e) => update({ score: e.target.valueAsNumber })}
          />
        </label>
        <button
          type="button"
          disabled={!count || applied}
          className="primary"
          onClick={() => setRule(draft)}
        >
          {applied ? "Uygulandı" : rule ? "Güncelle" : "Uygula"}
        </button>
      </div>
      <p className="text-xs" aria-live="polite">
        {Number(draft.amount) > 0 && !draft.amount.startsWith("0")
          ? count + " dosya eşleşiyor."
          : "Pozitif bir tam sayı girin."}
      </p>
      {rule && (
        <div className="flex flex-wrap items-center gap-3 text-violet-700 text-sm">
          <Check size={16} /> Etkin kural · {fields[rule.field]} · En az{" "}
          {rule.amount} {units[rule.unit]} önce · {rule.score}/9
          <button
            type="button"
            className="link ml-auto"
            onClick={() => setRule(null)}
          >
            <RotateCcw size={14} />
            Kuralı kaldır
          </button>
        </div>
      )}
    </section>
  );
}

function Tree({ scan, scores, setScores, timed }) {
  const [active, pick] = useState(0),
    [open, expand] = useState({ 0: true });
  const [zeroAttempt, setZeroAttempt] = useState(0);
  useEffect(() => {
    if (!zeroAttempt) return;
    const timer = setTimeout(() => setZeroAttempt(0), 4000);
    return () => clearTimeout(timer);
  }, [zeroAttempt]);
  const items = [];
  scan.nodes.forEach((node, id) => {
    const parent = items[node.parent];
    const item = {
      ...node,
      id,
      children: [],
      source: scores[id] != null ? id : node.autoZero ? null : parent?.source,
      score:
        scores[id] ?? timed[id] ?? (node.autoZero ? 0 : (parent?.score ?? 5)),
    };
    items.push(item);
    parent?.children.push(item);
  });
  function row(item, depth = 0) {
    const { id, children, name, folder, score } = item;
    const Icon = folder ? (open[id] ? FolderOpen : Folder) : FileText;
    return (
      <React.Fragment key={id}>
        <div
          className={"row " + (id === active ? "active" : "")}
          style={{ paddingLeft: 8 + depth * 16 }}
        >
          {children.length ? (
            <button
              type="button"
              aria-label={name + " aç/kapat"}
              aria-expanded={!!open[id]}
              onClick={() => expand({ ...open, [id]: !open[id] })}
            >
              <ChevronRight size={16} className={open[id] ? "rotate-90" : ""} />
            </button>
          ) : (
            <div className="w-4 shrink-0" />
          )}
          <button
            type="button"
            title={name}
            className="item-name"
            onClick={() => {
              pick(id);
              setZeroAttempt(0);
              if (folder) expand({ ...open, [id]: true });
            }}
          >
            <Icon size={18} color={folder ? "#7957eb" : "#959bb2"} />
            <span className="truncate">{name}</span>
            {timed[id] != null && scores[id] == null && (
              <History
                size={14}
                className="text-violet-600"
                aria-label="Zaman kuralı"
              />
            )}
            {item.copyOf ? (
              <small title="Kopya" className="text-violet-600">
                <Copy size={14} aria-label="Kopya" />
              </small>
            ) : item.category && (
              <small className="text-teal-700">{categories[item.category][0]}</small>
            )}
          </button>
          <small className="ml-auto">{size(item.size)}</small>
          <b className={"score s" + score + " shrink-0"}>{score}</b>
        </div>
        {open[id] && children.map((n) => row(n, depth + 1))}
      </React.Fragment>
    );
  }
  const node = items[active];
  return (
    <div className="grid md:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">
      <section className="!p-0 overflow-hidden">
        <div className="flex justify-between p-5">
          <b>
            {scan.count} dosya · {size(items[0].size)}
            {items.some((n) => n.copyOf) && (
              <span className="text-violet-600">
                {" "}
                · {items.filter((n) => n.copyOf).length} kopya
              </span>
            )}
          </b>
          <small>Önem / 9</small>
        </div>
        <div className="tree">{row(items[0])}</div>
      </section>
      <section className="space-y-4">
        <h3>
          <SlidersHorizontal /> Önem puanı
        </h3>
        <b className="block break-all">{node.name}</b>
        {!node.folder && (
          <div className="text-xs text-slate-500 space-y-1">
            {["accessed", "modified"].map((key) => (
              <div className="flex justify-between gap-1" key={key}>
                {fields[key]}
                <span>
                  {node[key] == null
                    ? "—"
                    : new Date(node[key]).toLocaleDateString("tr-TR")}
                </span>
              </div>
            ))}
          </div>
        )}
        {node.category === "empty" && (
          <p>Dosya boş (0 bayt). Silinmesi boş alan kazandırmaz.</p>
        )}
        {node.category === "download" && (
          <p>
            İndirme hâlâ devam ediyor olabilir. Puan otomatik olarak
            düşürülmedi.
          </p>
        )}
        {node.category === "staleDownload" && (
          <p>
            İndirme yarım kalmış olabilir. En az {scan.idleDays} gündür etkinlik
            kaydı yok. İndirmeye devam edecekseniz puanı yükseltebilirsiniz.
          </p>
        )}
        {node.temporary && (
          <div className="rounded-xl bg-teal-50 p-3 text-sm text-teal-800">
            Geçici dosya. Son {scan.idleDays} günde oluşturma, değişiklik veya
            erişim kaydı yok. Hâlâ gerekiyorsa puanını yükseltebilirsiniz.
          </div>
        )}
        {node.copyOf && (
          <div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-800">
            <span className="sr-only">Referans dosya</span>
            <div className="break-all font-medium">{node.copyOf}</div>
          </div>
        )}
        {node.reference && (
          <p>Referans dosya. Bu dosya için silme önerilmez.</p>
        )}
        <div className="relative">
          <div className="flex items-center justify-between">
            <label htmlFor="importance">Puan</label>
            <output
              htmlFor="importance"
              className="text-lg font-bold text-violet-600"
            >
              {node.score} / 9
            </output>
          </div>
          <input
            id="importance"
            type="range"
            min="0"
            max="9"
            step="1"
            value={node.score}
            aria-describedby={zeroAttempt ? "zero-note" : undefined}
            onChange={(e) => {
              const value = e.target.valueAsNumber;
              if (value === 0 && !node.autoZero) {
                e.target.value = node.score;
                setZeroAttempt((attempt) => attempt + 1);
                return;
              }
              setZeroAttempt(0);
              setScores({ ...scores, [active]: value });
            }}
          />
          <div
            aria-hidden="true"
            className="flex justify-between px-1 text-xs text-slate-500"
          >
            {Array.from({ length: 10 }, (_, v) => (
              <span
                key={v}
                className={
                  v === node.score
                    ? "font-bold text-violet-600"
                    : v === 0 && !node.autoZero
                      ? "opacity-50"
                      : ""
                }
              >
                {v}
              </span>
            ))}
          </div>
          {zeroAttempt > 0 && (
            <div id="zero-note" role="status" className="zero-note">
              0 puan yalnızca kopyalar, boş dosyalar, kullanılmayan geçici
              dosyalar ve yarım kalmış eski indirmeler için kullanılabilir.
            </div>
          )}
        </div>
        {!node.autoZero && node.source !== active && (
          <p className="break-words">
            {timed[active] != null
              ? "Zaman kuralı uygulandı"
              : node.source == null
                ? "Varsayılan puan"
                : items[node.source].name + " klasöründen devralındı"}
          </p>
        )}
        {scores[active] != null && (
          <button
            type="button"
            className="link"
            onClick={() => {
              const next = { ...scores };
              delete next[active];
              setZeroAttempt(0);
              setScores(next);
            }}
          >
            <RotateCcw size={15} />
            {timed[active] != null
              ? "Zaman kuralına dön"
              : node.autoZero
                ? categories[node.category][1] + " puanına dön"
                : active
                  ? "Üst klasörden devral"
                  : "Varsayılana dön"}
          </button>
        )}
        {node.folder && (
          <p>Alt öğeler bu puanı devralır. Elle verilen puanlar korunur.</p>
        )}
      </section>
    </div>
  );
}
const objectives = {
  balanced: "Dengeli",
  source: "Kaynak diskte yer aç",
  net: "Toplam depolama tasarrufu",
};
function DiskMeter({ label, disk, change = 0, preview = false }) {
  const used = disk.total - disk.free;
  const pct = (n) => Math.max(0, Math.min(100, (100 * n) / disk.total));
  const after = pct(used + change);
  return (
    <div className="space-y-2 min-w-0">
      <div className="flex justify-between gap-1 text-xs">
        <b>{label}</b>
        <span>
          %{format(pct(used))}
          {!preview && " → %" + format(after)}
        </span>
      </div>
      <div className="relative bg-slate-100 h-2.5 rounded-full overflow-hidden">
        <div
          className="absolute h-full bg-teal-400"
          style={{ width: Math.max(after, pct(used)) + "%" }}
        />
        <div
          className="absolute h-full bg-violet-500"
          style={{ width: Math.min(after, pct(used)) + "%" }}
        />
      </div>
      <p className="text-xs">
        Boş alan {size(disk.free)}
        {!preview && " → " + size(Math.max(0, disk.free - change))} · Toplam{" "}
        {size(disk.total)}
      </p>
    </div>
  );
}

function Destination({ opts, set, token }) {
  const [checked, check] = useState(null);
  const update = (patch) => set({ ...opts, ...patch });
  const total = Math.round(opts.capacity * 1073741824);
  const free = total - Math.round(opts.used * 1073741824);
  const available = Math.max(
    0,
    free - Math.max(268435456, Math.floor(free * 0.05)),
  );
  const valid = opts.used !== "" && total > 0 && free >= 0 && free <= total;
  const info = opts.real
    ? checked?.path === opts.destination
      ? checked
      : null
    : null;
  const disk = opts.real
    ? info?.disk
    : valid
      ? { total, free, available }
      : null;
  async function read() {
    const path = opts.destination;
    check({ path, pending: true });
    try {
      check({
        path,
        disk: await api("target", { token, destination: path, real: true }),
      });
    } catch (e) {
      check({ path, error: e.message });
    }
  }
  function field(key, label, min = 1, max = null) {
    return (
      <label className="grid gap-1 text-xs min-w-0">
        {label}
        <input
          required
          type="number"
          min={min}
          max={max ?? undefined}
          step="any"
          value={opts[key]}
          className="w-full text-sm"
          onChange={(e) => update({ [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <div className="mt-6 p-4 space-y-4 bg-slate-50 rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3>
          <FolderInput size={19} />
          Taşıma hedefi
        </h3>
        <select
          aria-label="Hedef türü"
          value={opts.real ? "real" : "sim"}
          onChange={(e) => {
            check(null);
            update({ real: e.target.value === "real" });
          }}
        >
          <option value="sim">Simülasyon</option>
          <option value="real">Gerçek disk</option>
        </select>
      </div>
      <label htmlFor="dest" className="block text-xs">
        Hedef klasör yolu
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="dest"
          required
          className="min-w-0 grow"
          value={opts.destination}
          onChange={(e) => update({ destination: e.target.value })}
          placeholder="D:\Yedek"
        />
        {opts.real && (
          <button
            type="button"
            className="secondary"
            disabled={info?.pending || !opts.destination.trim()}
            onClick={read}
          >
            {info?.pending ? "Okunuyor…" : "Diski kontrol et"}
          </button>
        )}
      </div>
      {opts.real ? (
        <p>
          Başka bir diskte bulunan mevcut bir klasör seçin. Kapasite planlama
          sırasında yeniden okunur.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {field("capacity", "Kapasite (GiB)", 0.000001)}
            {field("used", "Kullanılan (GiB)", 0, Number(opts.capacity))}
          </div>
          {!valid && (
            <p className="text-red-600">
              Kapasiteyi ve kullanılan alanı kontrol edin.
            </p>
          )}
        </>
      )}
      {info?.error && (
        <p role="alert" className="text-red-600">
          {info.error}
        </p>
      )}
      {disk && (
        <>
          <DiskMeter label="Hedef disk" disk={disk} preview />
          <p className="text-xs">
            Güvenlik payı {size(disk.free - disk.available)} ·{" "}
            <b>Taşınabilir alan {size(disk.available)}</b>
          </p>
          {!disk.available && (
            <p className="text-amber-700">
              Taşıma için alan kalmadı. Diğer işlemler değerlendirilebilir.
            </p>
          )}
        </>
      )}
      <label className="grid gap-1 text-xs">
        Tahmini yazma hızı
        <select
          className="w-full text-sm"
          value={opts.writeSpeed}
          onChange={(e) => update({ writeSpeed: +e.target.value })}
        >
          {[
            [1000, "NVMe SSD"],
            [400, "SATA SSD"],
            [100, "HDD"],
            [30, "USB"],
            [20, "Ağ"],
          ].map(([v, name]) => (
            <option value={v} key={v}>
              {name} · {v} MiB/sn
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function CleanupList({ files }) {
  return (
    <details className="text-sm mt-2">
      <summary>
        {files.length} silme önerisi ·{" "}
        {size(files.reduce((sum, f) => sum + f.size, 0))}
      </summary>
      <ul className="max-h-40 overflow-auto mt-2">
        {files.map((f) => (
          <li key={f.path} className="flex justify-between gap-3 py-1">
            <span className="break-all">{f.path}</span>
            <b className="shrink-0">{size(f.size)}</b>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Plans({ result, options, index, select }) {
  const current = result.plans[index];
  return (
    <>
      <h3>
        {objectives[options.objective]} · {size(options.goal)}
      </h3>
      <div className="grid md:grid-cols-3 gap-3">
        {result.plans.map((p, i) => (
          <button
            type="button"
            key={p.name}
            className="plan"
            aria-pressed={i === index}
            onClick={() => select(i)}
          >
            <b>{names[p.name]}</b>
            {i === result.best && (
              <em>
                <Trophy size={14} /> En iyi
              </em>
            )}
            {p.cost == null ? (
              <strong>Plan bulunamadı</strong>
            ) : (
              <>
                <strong>Maliyet {format(p.cost)}</strong>
                <div className="w-full space-y-1 text-sm">
                  {Object.entries({
                    "Kaynak kazancı": size(p.gain),
                    "Net tasarruf": size(p.net),
                    "Hedef kullanımı": size(p.moved),
                    "Tahmini işlem": format(p.seconds) + " sn",
                    "Değişen dosya": p.changed,
                  }).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span>{k}</span>
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
              </>
            )}
            <p>Arama süresi {p.ms} ms</p>
          </button>
        ))}
      </div>
      {current.cost == null ? (
        <section>
          {current.status === "PROVEN_INFEASIBLE"
            ? "Bu ayarlarla hedefe ulaşılamaz."
            : "Bu algoritma uygun plan bulamadı."}{" "}
          Hedefi küçültün veya işlem seçeneklerini değiştirin.
          {result.cleanup.length > 0 && (
            <div className="mt-3">
              <p>
                Bu silme önerileri tek başına hedefi karşılamıyor. Hiçbir dosya
                silinmedi.
              </p>
              <CleanupList files={result.cleanup} />
            </div>
          )}
          {result.target && (
            <p>Taşınabilir alan {size(result.target.available)}</p>
          )}
        </section>
      ) : (
        <section>
          <div className="grid sm:grid-cols-2 gap-5 bg-slate-50 p-4 rounded-xl mb-4">
            <DiskMeter
              label="Kaynak disk"
              disk={result.source}
              change={-current.gain}
            />
            {result.target && (
              <DiskMeter
                label={result.target.simulated ? "Sanal hedef" : "Hedef disk"}
                disk={result.target}
                change={current.moved}
              />
            )}
          </div>
          {result.target && (
            <p className="break-all mb-3 text-xs">
              {options.destination} · Taşınabilir alan{" "}
              {size(result.target.available)} ·{" "}
              {Math.min(
                options.writeSpeed,
                options.readSpeed,
                options.linkSpeed,
              )}{" "}
              MiB/sn
            </p>
          )}
          <div className="overflow-auto max-h-96">
            <table>
              <thead>
                <tr>
                  <th>Dosya ve gerekçe</th>
                  <th>Önem</th>
                  <th>İşlem</th>
                  <th>Kaynak</th>
                  <th>Net</th>
                </tr>
              </thead>
              <tbody>
                {current.rows.map((r) => (
                  <tr key={r.file_id}>
                    <td>
                      <details>
                        <summary>{r.path.split(/[\\/]/).pop()}</summary>
                        <p className="break-all">{r.path}</p>
                        {r.reason}
                      </details>
                    </td>
                    <td>{r.importance}/9</td>
                    <td>
                      <b className={r.action}>{actions[r.action]}</b>
                      {r.cleanup && <small>Otomatik · 0 puan</small>}
                    </td>
                    <td>{size(r.source_gain_estimate_bytes)}</td>
                    <td>
                      {size(
                        r.source_gain_estimate_bytes - r.destination_use_bytes,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
function Approvals({ plan, token, decisions, record, busy, wait }) {
  const key = (r) => plan.name + "/" + r.file_id;
  const pending = [];
  const reviewed = new Map();
  for (const row of plan.rows) {
    if (row.action === "KEEP") continue;
    const status = decisions[key(row)]?.status;
    if (!status || status === "running") pending.push(row);
    else reviewed.set(key(row), row);
  }
  // Decision keys retain the order in which the user reviewed the files.
  const rows = pending.concat(
    Object.keys(decisions)
      .filter((id) => reviewed.has(id))
      .map((id) => reviewed.get(id)),
  );
  const count = (status) =>
    rows.filter((r) => decisions[key(r)]?.status === status).length;
  async function approve(row) {
    if (busy || !row.approval) return;
    wait(true);
    record(key(row), { status: "running" });
    try {
      await api("approve", { token, approval: row.approval });
      record(key(row), { status: "done" });
    } catch (err) {
      record(key(row), { status: "error", message: err.message });
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div aria-live="polite">
        <h3>
          {names[plan.name]} · {rows.length} işlem
        </h3>
        <p>
          {count(undefined)} bekliyor · {count("done")} tamamlandı ·{" "}
          {count("cancel")} iptal · {count("error")} hata
        </p>
      </div>
      {rows.map((row) => {
        const id = key(row);
        const decision = decisions[id];
        const Icon = { DELETE: Trash2, COMPRESS: Archive, MOVE: FolderInput }[
          row.action
        ];
        return (
          <section className="approval" key={id}>
            <strong>{row.path}</strong>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
              <b
                className={`${row.action} inline-flex items-center gap-1 rounded-md px-2 py-1`}
              >
                <Icon size={14} />
                {actions[row.action]}
              </b>
              <span>{size(row.size_bytes)}</span>
              <span>· Önem {row.importance}/9</span>
              {!row.approval && !decision && (
                <span title="Taşıma için gerçek bir hedef seçip yeniden planlayın.">
                  Sanal hedef
                </span>
              )}
            </div>
            {!decision ? (
              <div className="ml-auto flex items-center gap-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => record(id, { status: "cancel" })}
                >
                  İptal et
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !row.approval}
                  onClick={() => approve(row)}
                >
                  Onayla
                </button>
              </div>
            ) : (
              <p
                role="status"
                className={
                  decision.status === "error"
                    ? "text-red-700"
                    : decision.status === "done"
                      ? "text-green-700"
                      : ""
                }
              >
                {
                  {
                    running: "İşleniyor…",
                    cancel: "İptal edildi",
                    done: "Tamamlandı",
                    error: "Hata",
                  }[decision.status]
                }
                {decision.message && " · " + decision.message}
              </p>
            )}
          </section>
        );
      })}
    </>
  );
}
const titles = [
  "Nerede yer açmak istiyorsunuz?",
  null,
  null,
  null,
  null,
];
function App() {
  const [step, go] = useState(0),
    [path, input] = useState(""),
    [scan, save] = useState(null),
    [scores, setScores] = useState({}),
    [rule, setRule] = useState(null),
    [result, show] = useState(null),
    [index, select] = useState(0),
    [decisions, setDecisions] = useState({}),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [opts, set] = useState({
      objective: "balanced",
      real: false,
      capacity: 500,
      used: 400,
      writeSpeed: 100,
      keep: true,
      cleanupZero: true,
      compress: true,
      move: false,
      remove: false,
      destination: "",
      amount: 10,
      unit: 1048576,
    });
  const options = {
    ...opts,
    readSpeed: 1000,
    linkSpeed: 1000,
    goal: Math.round(opts.amount * opts.unit),
  };
  const started = Object.values(decisions).some((d) => d.status !== "cancel");
  const current = result?.plans[index];
  const timed = timeScores(scan, rule);
  const cleanupFiles =
    step === 2
      ? scan.nodes.flatMap((node, id) => {
          if (!node.autoZero || node.reference || (scores[id] ?? 0) !== 0)
            return [];
          const parts = [node.name];
          for (
            let parent = node.parent;
            parent != null;
            parent = scan.nodes[parent].parent
          ) {
            parts.unshift(scan.nodes[parent].name);
          }
          return [{ path: parts.join("/"), size: node.size }];
        })
      : [];
  function change(i) {
    go(i);
    fail("");
    window.scrollTo(0, 0);
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    wait(true);
    fail("");
    try {
      if (step === 0) {
        const data = await api("scan", { path });
        save(data);
        setDecisions({});
        setScores({});
        setRule(null);
        set({
          ...opts,
          cleanupZero: true,
          destination: "",
          move: false,
          remove: false,
          compress: true,
        });
      }
      if (step === 2) {
        const data = await api("plan", {
          ...options,
          token: scan.token,
          scores: { ...timed, ...scores },
        });
        show(data);
        select(data.best ?? 0);
        setDecisions({});
      }
      if (step === 4) input("");
      change((step + 1) % steps.length);
    } catch (err) {
      fail(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <header>
        <div>
          <Layers /> SmartStorage <span>AI</span>
        </div>
      </header>
      <main>
        <nav>
          {steps.map((name, i) => (
            <React.Fragment key={name}>
              {i > 0 && <hr />}
              <button
                disabled={busy || i >= step || (started && i > 0)}
                onClick={() => change(i)}
                className={i <= step ? "done" : ""}
                aria-current={i === step ? "step" : undefined}
              >
                <i>{i < step ? <Check size={17} /> : i + 1}</i>
                {name}
              </button>
            </React.Fragment>
          ))}
        </nav>
        <form onSubmit={submit} className={step === 0 ? "intro" : ""}>
          {titles[step] && (
            <div className={step === 0 ? "hero" : ""}>
              {step === 0 && <DriveArt />}
              <div className="relative">
                <h1>{titles[step]}</h1>
              </div>
            </div>
          )}
          {step === 0 && (
            <section>
              <label htmlFor="path">Kaynak klasör yolu</label>
              <div className="field">
                <Folder />
                <input
                  id="path"
                  autoFocus
                  required
                  value={path}
                  onChange={(e) => input(e.target.value)}
                  placeholder="C:\Users\Kullanıcı\Belgeler"
                />
              </div>
            </section>
          )}
          {step === 1 && (
            <>
              <p className="break-all">{scan.root}</p>
              {scan.warnings.length > 0 && (
                <details>
                  <summary>Tarama uyarıları ({scan.warnings.length})</summary>
                  {scan.warnings.map((s, i) => (
                    <p key={i}>{s}</p>
                  ))}
                </details>
              )}
              <TimeRule {...{ scan, scores, rule, setRule }} />
              <Tree {...{ scan, scores, setScores, timed }} />
              {!scan.count && <p>Dosya bulunamadı. Başka bir klasör seçin.</p>}
            </>
          )}
          {step === 2 && (
            <section>
              <label className="grid gap-2 mb-5">
                Optimizasyon amacı
                <select
                  id="objective"
                  value={opts.objective}
                  onChange={(e) =>
                    set({
                      ...opts,
                      objective: e.target.value,
                      move: e.target.value === "net" ? false : opts.move,
                    })
                  }
                >
                  {Object.entries(objectives).map(([key, name]) => (
                    <option value={key} key={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="amount">Boş alan hedefi</label>
              <div className="flex gap-2 my-3">
                <input
                  className="w-32"
                  id="amount"
                  required
                  type="number"
                  min="0.000001"
                  step="any"
                  value={opts.amount}
                  onChange={(e) => set({ ...opts, amount: e.target.value })}
                />
                <select
                  aria-label="Birim"
                  value={opts.unit}
                  onChange={(e) => set({ ...opts, unit: +e.target.value })}
                >
                  <option value={1048576}>MiB</option>
                  <option value={1073741824}>GiB</option>
                </select>
              </div>
              <p>Taranan toplam boyut {size(scan.nodes[0].size)}</p>
              <div className="grid sm:grid-cols-2 gap-3 mt-6">
                {[
                  ["keep", "Koru", ShieldCheck],
                  ["compress", "Sıkıştır", Archive],
                  ["move", "Taşı", FolderInput],
                  ["remove", "Diğer dosyalar için silme öner", Trash2],
                ].map(([k, label, Icon]) => (
                  <label className="option" key={k}>
                    <Icon size={19} />
                    {label}
                    <input
                      className="ml-auto"
                      type="checkbox"
                      checked={opts[k]}
                      disabled={
                        k === "keep" ||
                        (k === "move" && opts.objective === "net")
                      }
                      onChange={() => set({ ...opts, [k]: !opts[k] })}
                    />
                  </label>
                ))}
              </div>
              {cleanupFiles.length > 0 && (
                <div className="mt-4 rounded-xl bg-violet-50 p-4">
                  <label className="flex items-center gap-2">
                    <input
                      id="cleanup-zero"
                      type="checkbox"
                      checked={opts.cleanupZero}
                      onChange={(e) =>
                        set({ ...opts, cleanupZero: e.target.checked })
                      }
                    />
                    0 puanlı dosyalar için doğrudan silme öner
                  </label>
                  {opts.cleanupZero && <CleanupList files={cleanupFiles} />}
                </div>
              )}
              {opts.move && (
                <Destination opts={opts} set={set} token={scan.token} />
              )}
            </section>
          )}
          {step === 3 && (
            <Plans
              result={result}
              options={options}
              index={index}
              select={select}
            />
          )}
          {step === 4 && (
            <Approvals
              plan={current}
              token={scan.token}
              decisions={decisions}
              record={(id, value) =>
                setDecisions((prev) => ({ ...prev, [id]: value }))
              }
              busy={busy}
              wait={wait}
            />
          )}
          {error && (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          )}
          <footer>
            {step > 0 && !started && (
              <button
                disabled={busy}
                type="button"
                onClick={() => change(step - 1)}
              >
                <ArrowLeft size={17} />
                Geri
              </button>
            )}
            <button
              className="primary ml-auto"
              disabled={
                busy ||
                (step === 1 && !scan.count) ||
                (step === 3 && !current.changed)
              }
            >
              {busy ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  {step === 0
                    ? "Taranıyor…"
                    : step === 4
                      ? "İşleniyor…"
                      : "Planlar hazırlanıyor…"}
                </>
              ) : (
                <>
                  {step === 0 && <ScanLine size={19} />}
                  {
                    [
                      "Taramayı başlat",
                      "İşlemleri seç",
                      "Planları oluştur",
                      "Onaya geç",
                      "Yeni tarama",
                    ][step]
                  }
                  {!!step && <ArrowRight size={17} />}
                </>
              )}
            </button>
          </footer>
        </form>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
