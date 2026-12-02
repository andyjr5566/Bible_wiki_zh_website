import type { Clan } from '../data/types';

export type TabId = 'split' | 'live' | 'taken';
export type StepperStage = 'east' | 'gilgal' | 'shiloh' | 'timnath' | 'refuge' | 'levite';

export interface AppState {
  tab: TabId;
  stepperStage: StepperStage;
  selectedPlaceId: string | null;
  selectedTribeId: string | null;
  selectedSegmentId: string | null;
  showTribes: boolean;
  showLevite: boolean;
  showRefuge: boolean;
  leviteClan: Clan | null;
  showJudges1: boolean;
  showAltSites: boolean;
  motion: boolean;
  theme: 'light' | 'dark';
  versionOpen: boolean;
  menuOpen: boolean;
  coachOpen: boolean;
  coachChapter: number;
  coachStep: number;
  peekPlaceId: string | null;
  returnScrollY: number | null;
  storyScene: number;
  storyProgress: number;
  archiveQuery: string;
  liveText: string;
}

function readInitialMotion(): boolean {
  try {
    const saved = window.localStorage.getItem('jld-motion');
    if (saved === 'off') return false;
    if (saved === 'on') return true;
  } catch {
    // 忽略無痕模式讀取限制
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return true;
}

function readInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem('jld-theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // 忽略無痕模式讀取限制
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

class Store {
  private state: AppState = {
    tab: 'split',
    stepperStage: 'shiloh',
    selectedPlaceId: null,
    selectedTribeId: null,
    selectedSegmentId: null,
    showTribes: true,
    showLevite: true,
    showRefuge: true,
    leviteClan: null,
    showJudges1: false,
    showAltSites: true,
    motion: readInitialMotion(),
    theme: readInitialTheme(),
    versionOpen: false,
    menuOpen: false,
    coachOpen: false,
    coachChapter: 0,
    coachStep: 0,
    peekPlaceId: null,
    returnScrollY: null,
    storyScene: 1,
    storyProgress: 0,
    archiveQuery: '',
    liveText: '',
  };

  private listeners = new Set<() => void>();

  constructor() {
    this.syncHtmlAttrs();
  }

  private syncHtmlAttrs() {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.motion = this.state.motion ? 'on' : 'off';
    document.documentElement.dataset.theme = this.state.theme;
  }

  get(): AppState {
    return this.state;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  patch(partial: Partial<AppState>) {
    this.state = { ...this.state, ...partial };
    this.emit();
  }

  setMotion(on: boolean) {
    try {
      window.localStorage.setItem('jld-motion', on ? 'on' : 'off');
    } catch {
      // 忽略無痕模式寫入限制
    }
    this.state = { ...this.state, motion: on };
    this.syncHtmlAttrs();
    this.emit();
  }

  setTheme(theme: 'light' | 'dark') {
    try {
      window.localStorage.setItem('jld-theme', theme);
    } catch {
      // 忽略無痕模式寫入限制
    }
    this.state = { ...this.state, theme };
    this.syncHtmlAttrs();
    this.emit();
    this.announce(theme === 'dark' ? '已切換為深色模式' : '已切換為淺色模式');
  }

  announce(text: string) {
    if (this.state.liveText === text) return;
    this.state = { ...this.state, liveText: text };
    const el = document.getElementById('jld-live-region');
    if (el) el.textContent = text;
  }

  selectPlace(placeId: string | null, label?: string) {
    this.patch({
      selectedPlaceId: placeId,
      selectedSegmentId: placeId ? null : this.state.selectedSegmentId,
      selectedTribeId: placeId ? null : this.state.selectedTribeId,
    });
    if (placeId && label) {
      this.announce(`已選取地點：${label}`);
    }
  }

  selectTribe(tribeId: string | null, label?: string) {
    this.patch({
      selectedTribeId: tribeId,
      selectedPlaceId: tribeId ? null : this.state.selectedPlaceId,
      selectedSegmentId: tribeId ? null : this.state.selectedSegmentId,
    });
    if (tribeId && label) {
      this.announce(`已選取支派：${label}`);
    }
  }

  selectSegment(segmentId: string | null, label?: string) {
    this.patch({
      selectedSegmentId: segmentId,
      selectedPlaceId: segmentId ? null : this.state.selectedPlaceId,
      selectedTribeId: segmentId ? null : this.state.selectedTribeId,
    });
    if (segmentId && label) {
      this.announce(`已選取界線：${label}`);
    }
  }

  setTab(tab: TabId) {
    const names: Record<TabId, string> = {
      split: '土地怎麼分',
      live: '人怎麼住',
      taken: '實際取得多少',
    };
    this.patch({
      tab,
      ...(tab !== 'split' ? { selectedSegmentId: null, selectedTribeId: null } : {}),
    });
    this.announce(`已切換到${names[tab]}`);
  }
}

export const store = new Store();
