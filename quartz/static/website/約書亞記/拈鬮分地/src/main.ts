import './styles/tokens.css';
import './styles/layout.css';
import './styles/map.css';
import './styles/ui.css';

import { el } from './ui/dom';
import { getPlaceName, LOT_TRIBE_ORDER, TRIBE_STYLES } from './ui/data';
import { store, type TabId } from './ui/store';
import { TopBar } from './ui/TopBar';
import { VersionModal } from './ui/VersionModal';
import { StoryController } from './story/StoryController';
import { Workbench } from './ui/Workbench';
import { Archive } from './ui/Archive';
import { PeekReturn } from './ui/PeekReturn';
import { Coach } from './ui/Coach';

function scrollElementToTop(elm: HTMLElement, offset = 56) {
  const y = window.scrollY + elm.getBoundingClientRect().top - offset;
  window.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
}

function initApp() {
  const root = document.getElementById('jld-app');
  if (!root) return;

  const skipLinks = el(
    'div',
    { className: 'jld-skip-links' },
    el('a', { href: '#story-section' }, '跳到主要內容'),
    el('a', { href: '#workbench-section' }, '直接跳到地圖'),
    el('a', { href: '#workbench-map-region' }, '跳到互動地圖畫布'),
  );

  const liveRegion = el('div', {
    id: 'jld-live-region',
    className: 'jld-sr-only',
    'aria-live': 'polite',
    'aria-atomic': 'true',
  });

  const versionModal = new VersionModal();
  const coach = new Coach();

  let storyCtrl: StoryController;
  let workbench: Workbench;
  let archive: Archive;

  const getTopbarOffset = (): number => {
    const tb = document.querySelector<HTMLElement>('.jld-topbar');
    return tb ? Math.round(tb.getBoundingClientRect().height) : 56;
  };

  const jumpToWorkbench = (tab?: TabId) => {
    if (tab) store.setTab(tab);
    scrollElementToTop(workbench.root, getTopbarOffset());
  };

  storyCtrl = new StoryController(
    () => versionModal.open(),
    jumpToWorkbench,
  );

  workbench = new Workbench(
    () => versionModal.open(),
    () => storyCtrl.scrollToScene(7),
  );

  archive = new Archive(() => versionModal.open());

  new PeekReturn((placeId) => {
    store.selectPlace(placeId, getPlaceName(placeId));
    scrollElementToTop(workbench.root, getTopbarOffset());
    workbench.focusPlaceOnMap(placeId);
  });

  const topBar = new TopBar({
    onJumpScene: (n) => storyCtrl.scrollToScene(n),
    onJumpWorkbench: jumpToWorkbench,
    onJumpArchive: (anchorId) => {
      const target = document.getElementById(anchorId) ?? archive.root;
      scrollElementToTop(target, getTopbarOffset() + 8);
    },
    onToggleCoach: () => {
      if (store.get().coachOpen) coach.close();
      else coach.open(0);
    },
  });

  const main = el('main', { id: 'main-content' },
    storyCtrl.root,
    workbench.root,
    archive.root,
  );

  root.replaceChildren(skipLinks, liveRegion, topBar.root, main);

  // Escape 取消選取
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !store.get().versionOpen && !store.get().menuOpen) {
      if (store.get().peekPlaceId) store.patch({ peekPlaceId: null });
      else if (store.get().selectedPlaceId || store.get().selectedSegmentId || store.get().selectedTribeId) {
        store.patch({ selectedPlaceId: null, selectedSegmentId: null, selectedTribeId: null });
      }
    }
  });

  // 僅在載入或外部 hash 變更時直達定位（不自動捲頁）
  const applyHash = () => {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return;

    const sceneMatch = /^scene-0?(\d{1,2})$/.exec(raw);
    if (sceneMatch) {
      const n = Math.max(1, Math.min(21, Number(sceneMatch[1])));
      storyCtrl.scrollToScene(n);
      return;
    }

    const lotMatch = /^lot-([1-7])$/.exec(raw);
    if (lotMatch) {
      const n = Number(lotMatch[1]);
      const id = LOT_TRIBE_ORDER[n - 1];
      store.setTab('split');
      store.selectTribe(id, TRIBE_STYLES[id].name);
      scrollElementToTop(workbench.root, getTopbarOffset());
      return;
    }

    if (raw === 'tab-split' || raw === 'tab-live' || raw === 'tab-taken') {
      const tab = raw.slice(4) as TabId;
      store.setTab(tab);
      scrollElementToTop(workbench.root, getTopbarOffset());
      return;
    }

    if (raw.startsWith('place-')) {
      store.selectPlace(raw, getPlaceName(raw));
      scrollElementToTop(workbench.root, getTopbarOffset());
      workbench.focusPlaceOnMap(raw);
      return;
    }

    if (raw.startsWith('seg-kanah')) {
      store.setTab('split');
      store.selectSegment(raw, '加拿河的界線');
      scrollElementToTop(workbench.root, getTopbarOffset());
      return;
    }

    if (raw.startsWith('allot-') || raw.startsWith('tribe-')) {
      const candidate = raw.startsWith('tribe-') ? `allot-${raw.slice(6).replace(/^allot-/, '')}` : raw;
      const tribeId = TRIBE_STYLES[candidate] ? candidate : raw;
      store.setTab('split');
      store.selectTribe(tribeId, TRIBE_STYLES[tribeId]?.name ?? tribeId);
      scrollElementToTop(workbench.root, getTopbarOffset());
      return;
    }

    if (
      raw === 'about' ||
      raw.startsWith('archive') ||
      raw.startsWith('problem-')
    ) {
      const target = document.getElementById(raw) ?? archive.root;
      scrollElementToTop(target, getTopbarOffset() + 8);
    }
  };

  requestAnimationFrame(() => {
    storyCtrl.updateFromScroll();
    applyHash();
  });

  window.addEventListener('hashchange', applyHash);
}

initApp();
