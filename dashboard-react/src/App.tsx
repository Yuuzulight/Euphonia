import { useCallback, useEffect, useState } from "react";
import { AppTabs } from "./components/AppTabs";
import { parseTab, canSwitch, type TabId } from "./lib/tabs";
import { nextLesson, loadDone } from "./lessons/lessons";
import { setActive } from "./audio/activeSet";
import type { Recording, ReferenceVoice } from "./types";
import {
  PITCH_ZONES,
  LOUD_ZONES,
  SD_ZONES,
  HNR_ZONES,
  JITTER_ZONES,
  WEIGHT_ZONES,
  MELODY_ZONES,
  FEM,
  zoneOf,
  zoneColor,
  zoneName,
  fmt,
  type Zone,
} from "./zones";
import { StatCard } from "./components/StatCard";
import { StarDiagram } from "./components/StarDiagram";
import { MetricModal } from "./components/MetricModal";
import { METRICS, type MetricKey } from "./metrics";
import { ResonanceCard } from "./components/ResonanceCard";
import { LineChart, type Point } from "./components/LineChart";
import { useThemeColors } from "./theme/ThemeProvider";
import { RecordingCard } from "./components/RecordingCard";
import { CheatSheet } from "./components/CheatSheet";
import { RegisterSection } from "./components/RegisterSection";
import { RecordButton } from "./components/RecordButton";
import { Teleprompter } from "./components/Teleprompter";
import { Singing } from "./pages/Singing";
import { Progress } from "./components/Progress";
import { LiveScreen } from "./components/LiveScreen";
import { LessonsView } from "./components/LessonsView";
import { ReferenceImport } from "./components/ReferenceImport";
import { ThemeToggle } from "./components/ThemeToggle";
import { LangToggle } from "./components/LangToggle";
import { TitleBar } from "./components/TitleBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { GeneratedInsight } from "./components/GeneratedInsight";
import { OnboardingModal } from "./components/OnboardingModal";
import { EngineStatusBadge } from "./components/EngineStatusBadge";
import { isBrowserMode } from "./browser/installBridge";
import { loadRecordingsWithAudio } from "./browser/browserBridge";
import {
  AnnotationsProvider,
  Note,
  Region,
} from "./annotations/AnnotationsProvider";
import {
  EuphoniaIcon,
  BowIcon,
  SparkleIcon,
  ContourIcon,
  InsightIcon,
  TrendsIcon,
  CardsIcon,
  BulbIcon,
} from "./components/icons";
import { t } from "./i18n";

export function App() {
  const colors = useThemeColors();
  const [recordings, setRecordings] = useState<Recording[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [references, setReferences] = useState<ReferenceVoice[]>([]);
  // which metric's reference modal is open + the card rect it grew from
  const [modal, setModal] = useState<{ key: MetricKey; rect: DOMRect } | null>(
    null,
  );
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [tab, setTab] = useState<TabId>(() => {
    try {
      return parseTab(localStorage.getItem("vc:tab"));
    } catch {
      return "today";
    }
  });
  const [lessonId, setLessonId] = useState<number | undefined>();
  const [recording, setRecording] = useState(false);
  // ids of the Singing / phrase-match recorders that are recording right now
  const [practiceIds, setPracticeIds] = useState<ReadonlySet<string>>(new Set());
  const reportPracticing = useCallback(
    (id: string, on: boolean) => setPracticeIds((s) => setActive(s, id, on)),
    [],
  );

  // bumped after every saved result so Progress reloads
  const [refreshKey, setRefreshKey] = useState(0);
  const onSaved = useCallback(() => setRefreshKey((k) => k + 1), []);

  function refetchRecordings() {
    const load = isBrowserMode
      ? loadRecordingsWithAudio()
      : fetch(`${import.meta.env.BASE_URL}recordings.json?t=${Date.now()}`).then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        });
    load
      .then((data: Recording[]) => setRecordings([...data].sort((a, b) => a.id - b.id)))
      .catch((e) => setError(String(e)));
  }

  useEffect(refetchRecordings, []);

  // auto-hiding scrollbar: fades in while actively scrolling (see
  // html.is-scrolling in index.css), fades back out shortly after.
  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout>;
    function onScroll() {
      document.documentElement.classList.add("is-scrolling");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        document.documentElement.classList.remove("is-scrolling");
      }, 900);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(hideTimer);
    };
  }, []);

  async function handleDeleteRecording(id: number) {
    await window.euphonia.deleteRecording(id);
    if (selectedId === id) setSelectedId(null);
    refetchRecordings();
  }

  // No proactive first-launch prompt: insights work instantly with no key
  // (see GeneratedInsight/insights.ts — Gemini is an opt-in upgrade, not a
  // requirement), so there's nothing that needs setting up before the app
  // is usable. The key setup screen stays reachable any time via the
  // Settings button below.

  // reference voices (real men/women) — degrade gracefully if missing.
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}reference.json?t=${Date.now()}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: ReferenceVoice[]) =>
        setReferences(Array.isArray(data) ? data : []),
      )
      .catch(() => setReferences([]));
  }, []);

  // switching tabs would unmount a running recorder and lose the take
  const locked = recording || practiceIds.size > 0;
  const goTab = (t: TabId) => {
    if (!canSwitch(locked, tab, t)) return;
    // a lesson id only applies to the switch that carried it; plain tab clicks drop it
    if (t !== "lessons") setLessonId(undefined);
    setTab(t);
  };

  const openModal = (key: MetricKey, rect: DOMRect) => setModal({ key, rect });

  const R = recordings ?? [];
  const latest = R.length ? R[R.length - 1] : null;
  // the recording currently in focus (defaults to the latest)
  const active =
    (selectedId != null ? R.find((r) => r.id === selectedId) : null) ?? latest;
  const pz = active ? zoneOf(PITCH_ZONES, active.pitch.mean_hz) : null;
  const isLatest = active && latest && active.id === latest.id;

  const mk = (sel: (r: Recording) => number | null): Point[] =>
    R.map((r) => ({ label: r.id, y: sel(r) }));

  return (
    <>
      {!isBrowserMode && <TitleBar />}
      {!isBrowserMode && <UpdateBanner />}
      {isBrowserMode && <EngineStatusBadge />}
      <div className="wrap">
      <header className="hero">
        <div style={{ position: "relative" }}>
          <div className="hero-text">
            <h1>
              <EuphoniaIcon title="Euphonia" /> Euphonia
            </h1>
            <p>{t("finding the sound that feels like you 💗✨")}</p>
          </div>
          <div style={{ position: "absolute", top: 0, right: 0, display: "flex", gap: 6 }}>
            <ThemeToggle />
            <LangToggle disabled={locked} />
            <button
              className="settings-btn"
              onClick={() => setShowOnboarding(true)}
              title={t("Settings")}
            >
              ⚙️
            </button>
          </div>
        </div>
        {isBrowserMode && (
          <p>
            Euphonia is moving to <a href="https://mashironlabs.com/euphonia/">Mashiron Labs</a>.{" "}
            <a href={import.meta.env.BASE_URL + "transfer/"}>Back up your recordings to move with it.</a>
          </p>
        )}
        {active && (
          <div className="latest-banner">
            💗 <b>#{active.id}</b> &middot; {active.label} &middot;{" "}
            <span style={{ color: "var(--ink-soft)" }}>{active.date}</span>
          </div>
        )}
      </header>

      {error && (
        <div className="empty">
          {t("couldn't load recordings 🌧️")}
          <br />
          {error}
        </div>
      )}

      <AppTabs active={tab} onChange={goTab} locked={locked} />
      <div className="tab-panel" id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>

      {tab === "today" && <TodayTab onOpenLesson={(id) => { setLessonId(id); goTab("lessons"); }} onListen={() => goTab("live")} />}

      {tab === "live" && <LiveScreen />}

      {tab === "lessons" && <LessonsView openId={lessonId} />}

      {tab === "progress" && <Progress refreshKey={refreshKey} />}

      {tab === "takes" && (
      <>
      <div className="takes-layout">
      <aside className="takes-rail">
      <RecordButton onRecorded={refetchRecordings} onRecordingChange={setRecording} />

      {/* recording switcher */}
      {R.length > 1 && (
        <div className="takes-list" role="group" aria-label={t("Your takes")}>
          {[...R].reverse().map((r) => (
            <button
              key={r.id}
              type="button"
              aria-current={active && r.id === active.id ? "true" : undefined}
              onClick={() => setSelectedId(r.id)}
            >
              <span className="take-name">#{r.id} · {r.label}</span>
              {latest && r.id === latest.id && <span className="cap">{t("latest")}</span>}
            </button>
          ))}
        </div>
      )}
      </aside>
      <div className="takes-main">
      <Teleprompter running={recording || practiceIds.size > 0} />

      {active && (
        <AnnotationsProvider recording={active}>
          <Region id="region.top" />

          {/* 🎀 This take */}
          <section>
            <h2 className="section-title">
              <BowIcon /> {isLatest ? t("Latest take") : t("Take #{id}", { id: active.id })}
            </h2>
            <p className="take-hint">
              {t("🔍 tap any card with a colored bar to see how you compare to real voices")}
            </p>
            <div className="stat-grid">
              <StatCard
                title={t("Pitch (avg)")}
                value={active.pitch.mean_hz}
                unit="Hz"
                zones={PITCH_ZONES}
                lo={100}
                hi={260}
                metricKey="pitch"
                onExpand={openModal}
                sub={
                  <Note id="note.pitch">
                    {pz ? (
                      <>
                        you're in the <b>{zoneName(pz)}</b> zone — 165 Hz+ reads
                        feminine to most ears 💕
                      </>
                    ) : (
                      ""
                    )}
                  </Note>
                }
              />
              <StatCard
                title={t("Pitch range")}
                value={active.pitch.range_hz}
                unit="Hz"
                sub={
                  <>
                    {fmt(active.pitch.min_hz)}–{fmt(active.pitch.max_hz)} Hz ·
                    {t("wider = more melodic & expressive")}
                  </>
                }
              />
              <StatCard
                title={t("Loudness")}
                value={active.intensity.mean_db}
                unit="dB"
                zones={LOUD_ZONES}
                lo={45}
                hi={78}
                metricKey="loudness"
                onExpand={openModal}
                sub={
                  <Note id="note.loudness">
                    {t("louder = more present & confident 📣")}
                  </Note>
                }
              />
              <StatCard
                title={t("Pitch variability")}
                value={active.pitch.sd_hz}
                unit="Hz"
                zones={SD_ZONES}
                lo={0}
                hi={60}
                metricKey="sd"
                onExpand={openModal}
                sub={t("how much your melody moves · ~20–40 Hz is lively, natural speech")}
              />
              <StatCard
                title={t("Clarity (HNR)")}
                value={active.voice_quality.hnr_db}
                unit="dB"
                zones={HNR_ZONES}
                lo={0}
                hi={30}
                metricKey="hnr"
                onExpand={openModal}
                sub={t("higher = clearer, lower = breathier · runs lower on full passages than a held vowel")}
              />
              <StatCard
                title={t("Steadiness (jitter)")}
                value={active.voice_quality.jitter_pct}
                unit="%"
                zones={JITTER_ZONES}
                lo={0}
                hi={3}
                metricKey="jitter"
                onExpand={openModal}
                sub={
                  <>
                    {t("lower = steadier · shimmer {shimmer}% (under ~3.8% is steady)", { shimmer: fmt(active.voice_quality.shimmer_pct) })}
                  </>
                }
              />
              <StatCard
                title={t("Weight")}
                value={active.weight?.h1a3c_db ?? null}
                unit="dB"
                zones={WEIGHT_ZONES}
                lo={0}
                hi={20}
                metricKey="weight"
                onExpand={openModal}
                sub={
                  <Note id="note.weight">
                    source spectral tilt (corrected H1*–A3*) — the <i>thickness</i>{" "}
                    of the voice itself (separate from pitch & resonance) · lighter
                    leans feminine. <b>Heads up:</b> weight is hard to pin to a
                    gender across people (lots of overlap), so it's most useful as{" "}
                    <b>your own change over time</b>, not a vs-others verdict.
                  </Note>
                }
              />
            </div>
            <div style={{ marginTop: 16 }}>
              <StarDiagram rec={active} refs={references} />
            </div>
          </section>

          <Region id="region.afterLatest" />

          {/* ✨ Resonance */}
          <section>
            <h2 className="section-title">
              <SparkleIcon /> {t("Resonance")}{" "}
              <span style={{ fontSize: 12, fontWeight: 400, color: "var(--ink-soft)" }}>
                {t('· the "size" your voice sounds, separate from pitch')}
              </span>
            </h2>
            <ResonanceCard r={active} onExpand={openModal} />
          </section>

          <Region id="region.afterResonance" />

          {/* 🎚️ Register & phrasing */}
          <section>
            <h2 className="section-title">
              <ContourIcon /> {t("Register & phrasing")}{" "}
              <span style={{ fontSize: 12, fontWeight: 400, color: "var(--ink-soft)" }}>
                {t("· where your voice holds vs. falls out of register")}
              </span>
            </h2>
            <RegisterSection />
          </section>

          <Region id="region.afterRegister" />

          {/* 🔍 Insights for this take */}
          <section>
            <h2 className="section-title">
              <InsightIcon /> {t("Insights for this take")}{" "}
              <span style={{ fontSize: 12, fontWeight: 400, color: "var(--ink-soft)" }}>
                {t("· custom analysis of what to work on next")}
              </span>
            </h2>
            <GeneratedInsight recording={active} />
          </section>

          <Region id="region.bottom" />
        </AnnotationsProvider>
      )}

      {/* 🎯 Reference targets */}
      <section>
        <h2 className="section-title">{t("Reference targets")}</h2>
        <ReferenceImport latest={latest} references={references} onRecordingChange={reportPracticing} onSaved={onSaved} />
      </section>

      {/* Singing */}
      <section>
        <h2 className="section-title">{t("Singing practice")}</h2>
        <Singing onRecordingChange={reportPracticing} onSaved={onSaved} />
      </section>

      {/* 📈 Trends over time (across all recordings) */}
      <section>
        <h2 className="section-title">
          <TrendsIcon /> {t("Trends over time")}
        </h2>
        <div className="chart-grid">
          {R.length < 2 && (
            <p className="cap" style={{ gridColumn: "1/-1", margin: "0 0 4px" }}>
              {t("add another recording to watch your trends take shape ✨")}
            </p>
          )}
          <ChartCard
            h={t("Pitch (avg)")}
            cap={t("pink band = feminine zone (165 Hz+)")}
            color={colors.chart1}
            data={mk((r) => r.pitch.mean_hz)}
            band={[165, 260]}
            bandColor={zoneColor(FEM, colors)}
          />
          <ChartCard
            h={t("In-register melody")}
            cap={t("true expressiveness, crashes removed (st)")}
            color={colors.chart2}
            data={mk((r) => r.register?.in_register_semitones_sd ?? null)}
            bands={MELODY_ZONES}
          />
          <ChartCard
            h={t("Phrase endings landed")}
            cap={t("% of phrases that stayed in register")}
            color={colors.chart3}
            data={mk((r) => r.register?.phrases_landed_pct ?? null)}
            band={[80, 100]}
            bandColor={colors.chart3Band}
          />
          <ChartCard
            h={t("Resonance (F2)")}
            cap={t("brightness / vocal-tract size cue")}
            color={colors.chart4}
            data={mk((r) => r.formants.f2_hz)}
            band={[1850, 2400]}
            bandColor={colors.chart4Band}
          />
          <ChartCard
            h={t("Weight")}
            cap={t("spectral tilt · lower = lighter / more feminine")}
            color={colors.chart5}
            data={mk((r) => r.weight?.h1a3c_db ?? null)}
            bands={WEIGHT_ZONES}
          />
        </div>
      </section>

      {/* 📖 All recordings */}
      <section>
        <h2 className="section-title">
          <CardsIcon /> {t("All recordings")}
        </h2>
        <div className="rec-grid">
          {R.length === 0 ? (
            <div className="empty">
              {t("no recordings yet 💗")}
              <br />
              {t("run the analyzer to add your first one!")}
            </div>
          ) : (
            [...R].reverse().map((r) => (
              <div
                key={r.id}
                onClick={() => setSelectedId(r.id)}
                style={{ cursor: "pointer" }}
                title={t("click to view this take above")}
              >
                <RecordingCard r={r} onDelete={() => handleDeleteRecording(r.id)} />
              </div>
            ))
          )}
        </div>
      </section>

      {/* 💡 Cheat sheet */}
      <section>
        <h2 className="section-title">
          <BulbIcon /> {t("What do these mean?")}
        </h2>
        <CheatSheet />
      </section>
      </div>
      </div>
      </>
      )}
      </div>

      <footer>
        {t("made with 🩷")} &middot; {t("numbers are a compass, not a judge")} &middot; {t("your ears matter most")}
      </footer>

      {modal && (
        <MetricModal
          metric={METRICS[modal.key]}
          recordings={R}
          references={references}
          activeId={active?.id ?? null}
          origin={modal.rect}
          onClose={() => setModal(null)}
        />
      )}

      <OnboardingModal
        open={showOnboarding}
        onClose={() => setShowOnboarding(false)}
        onAllDeleted={() => {
          setSelectedId(null);
          refetchRecordings();
        }}
      />
      </div>
    </>
  );
}

interface ChartCardProps {
  h: string;
  cap: string;
  color: string;
  data: Point[];
  band?: [number, number];
  bandColor?: string;
  bands?: Zone[];
}

function TodayTab({ onOpenLesson, onListen }: { onOpenLesson: (id: number) => void; onListen: () => void }) {
  const lesson = nextLesson(loadDone());
  return (
    <div className="today">
      <div className="today-card">
        <p className="today-kicker">{t("Next lesson")}</p>
        <h2>{lesson.title}</h2>
        <p>{lesson.summary.split(/(?<=\.)\s/)[0]}</p>
        <div className="today-actions">
          <button className="today-btn" onClick={() => onOpenLesson(lesson.id)}>{t("Open lesson")}</button>
          <button className="today-btn" onClick={onListen}>{t("Go to Live")}</button>
        </div>
        <p className="cap">{t("Live listens without saving anything; Takes records a take for analysis.")}</p>
      </div>
    </div>
  );
}

function ChartCard({ h, cap, color, data, band, bandColor, bands }: ChartCardProps) {
  const colors = useThemeColors();
  // bands come in as zone keys (see zones.ts) — resolve each to this theme's
  // actual color before handing them to LineChart, which just wants hex.
  const resolvedBands = bands?.map((z) => ({
    from: z.from,
    to: z.to,
    color: zoneColor(z.color, colors),
  }));
  return (
    <div className="chart-card">
      <h3>{h}</h3>
      <p className="cap">{cap}</p>
      <LineChart
        points={data}
        color={color}
        band={band}
        bandColor={bandColor}
        bands={resolvedBands}
      />
    </div>
  );
}
