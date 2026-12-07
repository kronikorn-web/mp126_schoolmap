import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  MapPin,
  Moon,
  RotateCcw,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CAMPUS_LOCATIONS,
  CampusLocation,
  CampusZone,
  ZONE_LABELS,
} from './data/locations';
import { SchoolMapEngine } from './scene/SchoolMapEngine';

const ZONE_ORDER: CampusZone[] = ['front', 'center', 'left', 'right'];
const MARCH_AUDIO_SRC = '/assets/aistudio/Marsh_music-Banngon__1__996f57b8.mp3';
const MARCH_DEFAULT_VOLUME = 0.1;

function formatThaiTime(hours: number): string {
  const normalized = ((hours % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.round((normalized - h) * 60);
  const hh = String(m === 60 ? (h + 1) % 24 : h).padStart(2, '0');
  const mm = String(m === 60 ? 0 : m).padStart(2, '0');
  return `${hh}:${mm} น.`;
}

function getPeriodLabel(hours: number): string {
  if (hours >= 5.5 && hours < 9) return 'ช่วงเช้า';
  if (hours >= 9 && hours < 16.5) return 'กลางวัน';
  if (hours >= 16.5 && hours < 19) return 'ช่วงเย็น';
  return 'กลางคืน · เปิดไฟอาคาร';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SchoolMapEngine | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [timeOfDay, setTimeOfDay] = useState<number>(13.5);
  const [labelsVisible, setLabelsVisible] = useState<boolean>(true);
  const [leftMenuOpen, setLeftMenuOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [rightPanelOpen, setRightPanelOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [webglError, setWebglError] = useState<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicEnabledRef = useRef<boolean>(true);
  const [isMusicPlaying, setIsMusicPlaying] = useState<boolean>(false);

  const isNightUI = timeOfDay >= 18.2 || timeOfDay < 5.5;

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    try {
      const engine = new SchoolMapEngine(container, {
        onSelectLocation: (id) => {
          setSelectedId(id);
        },
        onWebGLContextError: () => {
          setWebglError(true);
        },
        onWebGLContextRestored: () => {
          setWebglError(false);
        },
      });
      engineRef.current = engine;

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglError(true);
    }
  }, []);

  // Sync time of day
  useEffect(() => {
    engineRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay]);

  // Sync label visibility
  useEffect(() => {
    engineRef.current?.setLabelsVisible(labelsVisible);
  }, [labelsVisible]);

  // Background march music (looping at 70% volume)
  useEffect(() => {
    const audio = new Audio(MARCH_AUDIO_SRC);
    audio.loop = true;
    audio.volume = MARCH_DEFAULT_VOLUME;
    audio.preload = 'auto';
    audioRef.current = audio;

    let unlocked = false;
    const removeUnlockListeners = () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };

    const handlePlay = () => {
      unlocked = true;
      removeUnlockListeners();
      setIsMusicPlaying(true);
    };
    const handlePause = () => setIsMusicPlaying(false);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);

    const tryPlay = () => {
      if (!musicEnabledRef.current) return;
      audio.volume = MARCH_DEFAULT_VOLUME;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            unlocked = true;
            removeUnlockListeners();
          })
          .catch(() => {
            // Browser blocked unmuted autoplay; wait for first user gesture
          });
      }
    };

    const unlockAudio = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('[data-music-toggle="true"]')
      ) {
        return;
      }
      if (unlocked || !musicEnabledRef.current) {
        removeUnlockListeners();
        return;
      }
      tryPlay();
    };

    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    tryPlay();

    return () => {
      removeUnlockListeners();
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, []);

  const handleToggleMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audio.paused) {
      musicEnabledRef.current = false;
      audio.pause();
    } else {
      musicEnabledRef.current = true;
      audio.volume = MARCH_DEFAULT_VOLUME;
      audio.play().catch(() => {});
    }
  }, []);

  const handleSelectLocation = useCallback((loc: CampusLocation) => {
    setSelectedId(loc.id);
    engineRef.current?.focusCamera(loc.cameraPos, loc.cameraTarget);
  }, []);

  const handleResetOverview = useCallback(() => {
    setSelectedId(null);
    engineRef.current?.resetOverview();
  }, []);

  const selectedLocation = useMemo(
    () => CAMPUS_LOCATIONS.find((l) => l.id === selectedId) ?? null,
    [selectedId]
  );

  const handleCycleLocation = useCallback(
    (delta: number) => {
      if (!CAMPUS_LOCATIONS.length) return;
      const idx = CAMPUS_LOCATIONS.findIndex((l) => l.id === selectedId);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + delta + CAMPUS_LOCATIONS.length) % CAMPUS_LOCATIONS.length;
      handleSelectLocation(CAMPUS_LOCATIONS[nextIdx]);
    },
    [selectedId, handleSelectLocation]
  );

  const groupedLocations = useMemo(() => {
    return ZONE_ORDER.map((zone) => ({
      zone,
      label: ZONE_LABELS[zone],
      items: CAMPUS_LOCATIONS.filter((l) => l.zone === zone),
    }));
  }, []);

  // Surface theme colors (no backdrop-filter over WebGL!)
  const panelSurface = isNightUI
    ? 'bg-slate-900/92 text-slate-100 border border-slate-700/80 shadow-xl'
    : 'bg-white/94 text-slate-900 border border-slate-200/90 shadow-lg';

  const mutedText = isNightUI ? 'text-slate-400' : 'text-slate-500';
  const dividerColor = isNightUI ? 'border-slate-800' : 'border-slate-200/80';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-sky-200">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="แผนที่โรงเรียน 3 มิติ"
      />

      {/* WebGL Fallback Overlay */}
      {webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900 text-white p-6">
          <div className="max-w-md rounded-2xl bg-slate-800 border border-slate-700 p-6 text-center space-y-4">
            <h2 className="font-display text-xl font-semibold">
              ไม่สามารถแสดงผลกราฟิก 3 มิติได้
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              เบราว์เซอร์หรืออุปกรณ์นี้ยังไม่รองรับ WebGL กรุณารีเฟรชหน้าเว็บหรือเปิดใช้งาน Hardware Acceleration
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-sm font-medium transition-colors"
            >
              โหลดหน้าใหม่
            </button>
          </div>
        </div>
      )}

      {/* Floating 3D Projected Thai Building Labels */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {CAMPUS_LOCATIONS.filter((loc) => !loc.hideLabel).map((loc) => {
          const isSelected = selectedId === loc.id;
          return (
            <button
              key={loc.id}
              ref={(el) => engineRef.current?.registerLabelElement(loc.id, el)}
              onClick={() => handleSelectLocation(loc)}
              style={{
                opacity: 0,
                display: labelsVisible ? 'flex' : 'none',
              }}
              className={`pointer-events-auto absolute top-0 left-0 flex flex-col items-center group transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-orange-500 ${
                isSelected ? 'z-20' : 'z-10'
              }`}
              title={`คลิกเพื่อซูมดู ${loc.name}`}
            >
              <span
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shadow-md border transition-transform duration-150 group-hover:scale-105 ${
                  isSelected
                    ? 'bg-orange-600 text-white border-orange-400 scale-105'
                    : isNightUI
                      ? 'bg-slate-900/92 text-slate-100 border-slate-700 hover:border-orange-400'
                      : 'bg-white/95 text-slate-800 border-slate-200 hover:border-orange-500'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: isSelected ? '#ffffff' : loc.accentColor,
                  }}
                />
                <span>{loc.shortName}</span>
              </span>
              <span
                className={`w-0.5 h-2.5 ${
                  isSelected
                    ? 'bg-orange-500'
                    : isNightUI
                      ? 'bg-slate-400/80'
                      : 'bg-slate-700/60'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Top-Left Brand & Overview Reset */}
      <header className="pointer-events-none absolute top-4 left-4 right-4 z-20 flex items-start justify-between gap-4">
        <div
          className={`pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-2.5 transition-colors duration-200 ${panelSurface}`}
        >
          <div className="w-9 h-9 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-semibold leading-tight truncate">
              โรงเรียนบ้านง่อนหนองพะเนาว์มิตรภาพที่ 126
            </h1>
            <p className={`text-xs leading-tight mt-0.5 ${mutedText}`}>
              แผนที่โรงเรียน 3 มิติแบบโต้ตอบได้ · สพป.สกลนคร เขต 2
            </p>
          </div>
          <button
            onClick={handleResetOverview}
            className={`ml-2 hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedId === null
                ? 'bg-orange-600 text-white'
                : isNightUI
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
            title="กลับสู่มุมมองภาพรวมทั้งหมด"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>ภาพรวม</span>
          </button>
        </div>

        {/* Top-Right Controls: Background March Music & Mobile Overview */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            data-music-toggle="true"
            onClick={handleToggleMusic}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${panelSurface}`}
            aria-label={
              isMusicPlaying
                ? 'ปิดเสียงเพลงมาร์ชโรงเรียน'
                : 'เปิดเสียงเพลงมาร์ชโรงเรียน'
            }
            title={
              isMusicPlaying
                ? 'คลิกเพื่อปิดเพลงมาร์ชโรงเรียน'
                : 'คลิกเพื่อเปิดเพลงมาร์ชโรงเรียน'
            }
          >
            {isMusicPlaying ? (
              <Volume2 className="w-4 h-4 text-orange-500 shrink-0" />
            ) : (
              <VolumeX className={`w-4 h-4 shrink-0 ${mutedText}`} />
            )}
            <span className="hidden sm:inline whitespace-nowrap">
              {isMusicPlaying ? 'เพลงมาร์ช' : 'เปิดเพลงมาร์ช'}
            </span>
          </button>

          <button
            onClick={handleResetOverview}
            className={`sm:hidden p-2.5 rounded-xl transition-colors ${panelSurface}`}
            aria-label="ภาพรวมโรงเรียน"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Left Menu: Select Building / Zone (เมนูด้านซ้าย) */}
      <aside className="pointer-events-none absolute top-22 left-4 bottom-16 z-20 flex items-start">
        {leftMenuOpen ? (
          <nav
            aria-label="เมนูเลือกอาคารและสถานที่"
            className={`pointer-events-auto w-60 max-h-full flex flex-col rounded-xl overflow-hidden transition-colors duration-200 ${panelSurface}`}
          >
            <div
              className={`flex items-center justify-between px-3.5 py-2.5 border-b ${dividerColor}`}
            >
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-orange-600 shrink-0" />
                <span className="font-display text-xs font-semibold">
                  จุดสำคัญในโรงเรียน
                </span>
              </div>
              <button
                onClick={() => setLeftMenuOpen(false)}
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  isNightUI ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
                aria-label="ซ่อนเมนูด้านซ้าย"
                title="ซ่อนเมนู"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-2.5 py-2 space-y-3">
              {groupedLocations.map((group) => (
                <div key={group.zone}>
                  <div
                    className={`px-2 pb-1 text-[11px] font-semibold ${mutedText}`}
                  >
                    {group.label}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((loc) => {
                      const active = selectedId === loc.id;
                      return (
                        <button
                          key={loc.id}
                          onClick={() => handleSelectLocation(loc)}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-orange-600 text-white shadow-sm'
                              : isNightUI
                                ? 'text-slate-200 hover:bg-slate-800'
                                : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: active
                                ? '#ffffff'
                                : loc.accentColor,
                            }}
                          />
                          <span className="truncate">{loc.shortName}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </nav>
        ) : (
          <button
            onClick={() => setLeftMenuOpen(true)}
            className={`pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors ${panelSurface}`}
          >
            <MapPin className="w-4 h-4 text-orange-600" />
            <span>เลือกอาคาร</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </aside>

      {/* Right Control Bar: Day / Night Time Control (แถบปรับเวลากลางวัน/กลางคืน ด้านขวา) */}
      <aside className="pointer-events-none absolute top-22 right-4 z-20 flex flex-col items-end gap-2">
        {rightPanelOpen ? (
          <div
            className={`pointer-events-auto w-60 rounded-xl p-3.5 space-y-3 transition-colors duration-200 ${panelSurface}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isNightUI ? (
                  <Moon className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Sun className="w-4 h-4 text-orange-500 shrink-0" />
                )}
                <span className="font-display text-xs font-semibold">
                  เวลากลางวัน / กลางคืน
                </span>
              </div>
              <button
                onClick={() => setRightPanelOpen(false)}
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  isNightUI ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
                aria-label="ซ่อนแถบเวลา"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Day / Night Quick Switch */}
            <div
              className={`grid grid-cols-2 gap-1 p-1 rounded-lg ${
                isNightUI ? 'bg-slate-800' : 'bg-slate-100'
              }`}
            >
              <button
                onClick={() => setTimeOfDay(13.5)}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  !isNightUI
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-orange-500" />
                <span>กลางวัน</span>
              </button>
              <button
                onClick={() => setTimeOfDay(21.0)}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isNightUI
                    ? 'bg-slate-950 text-amber-300 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-amber-400" />
                <span>กลางคืน</span>
              </button>
            </div>

            {/* Continuous Time Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className={mutedText}>{getPeriodLabel(timeOfDay)}</span>
                <span className="font-semibold tabular-nums">
                  {formatThaiTime(timeOfDay)}
                </span>
              </div>

              <input
                type="range"
                min={5}
                max={24}
                step={0.1}
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(parseFloat(e.target.value))}
                aria-label="ปรับช่วงเวลากลางวันและกลางคืน"
                className="time-slider w-full rounded-full"
                style={{
                  background:
                    'linear-gradient(90deg, #1e293b 0%, #fb923c 18%, #38bdf8 48%, #f97316 74%, #0f172a 92%)',
                }}
              />

              {/* 4 Quick Time Presets */}
              <div className="grid grid-cols-4 gap-1 pt-0.5">
                {[
                  { label: 'เช้า', hour: 7.5, icon: Sunrise },
                  { label: 'เที่ยง', hour: 13.0, icon: Sun },
                  { label: 'เย็น', hour: 18.0, icon: Sunset },
                  { label: 'ค่ำ', hour: 21.0, icon: Moon },
                ].map((preset) => {
                  const Icon = preset.icon;
                  const active = Math.abs(timeOfDay - preset.hour) < 0.8;
                  return (
                    <button
                      key={preset.label}
                      onClick={() => setTimeOfDay(preset.hour)}
                      className={`flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-orange-600 text-white'
                          : isNightUI
                            ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Label Visibility Toggle */}
            <div className={`pt-2 border-t ${dividerColor}`}>
              <button
                onClick={() => setLabelsVisible((v) => !v)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isNightUI
                    ? 'hover:bg-slate-800 text-slate-200'
                    : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>ป้ายชื่ออาคาร</span>
                <span className="flex items-center gap-1 text-orange-600">
                  {labelsVisible ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>แสดง</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>ซ่อน</span>
                    </>
                  )}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setRightPanelOpen(true)}
            className={`pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors ${panelSurface}`}
          >
            {isNightUI ? (
              <Moon className="w-4 h-4 text-amber-400" />
            ) : (
              <Sun className="w-4 h-4 text-orange-500" />
            )}
            <span className="tabular-nums">{formatThaiTime(timeOfDay)}</span>
          </button>
        )}
      </aside>

      {/* Bottom Selected Building Detail Drawer OR Quiet Controls Hint */}
      <footer className="pointer-events-none absolute bottom-4 left-4 right-4 z-20 flex justify-center">
        {selectedLocation ? (
          <div
            className={`pointer-events-auto w-full max-w-xl rounded-xl p-4 transition-colors duration-200 ${panelSurface}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className={`text-xs ${mutedText} flex items-center gap-1.5`}>
                  <span>{selectedLocation.zoneLabel}</span>
                  {selectedLocation.floors && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedLocation.floors}</span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-base font-semibold mt-0.5 truncate">
                  {selectedLocation.name}
                </h2>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => handleCycleLocation(-1)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isNightUI ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                  }`}
                  aria-label="อาคารก่อนหน้า"
                  title="อาคารก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleCycleLocation(1)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isNightUI ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                  }`}
                  aria-label="อาคารถัดไป"
                  title="อาคารถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={handleResetOverview}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isNightUI ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                  }`}
                  aria-label="ปิดและกลับสู่มุมมองภาพรวม"
                  title="กลับสู่มุมมองภาพรวม"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className={`text-xs sm:text-sm leading-relaxed mt-2 ${isNightUI ? 'text-slate-300' : 'text-slate-600'}`}>
              {selectedLocation.description}
            </p>

            <div className={`mt-2.5 pt-2.5 border-t ${dividerColor} flex flex-wrap gap-x-4 gap-y-1 text-xs ${mutedText}`}>
              {selectedLocation.highlights.map((item) => (
                <span key={item} className="whitespace-nowrap">
                  • {item}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div
            className={`pointer-events-auto rounded-xl px-4 py-2 text-xs transition-colors duration-200 ${panelSurface}`}
          >
            <span className={mutedText}>
              ลากเมาส์เพื่อหมุน 360° · เลื่อนล้อเมาส์เพื่อซูม · คลิกขวาเพื่อเลื่อนมุมมอง · คลิกที่อาคารหรือป้ายชื่อเพื่อเข้าชม
            </span>
          </div>
        )}
      </footer>
    </div>
  );
}
