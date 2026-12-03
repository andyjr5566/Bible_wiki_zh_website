import { el, svgEl } from '../ui/dom';
import {
  CLAN_META,
  CONTENT,
  LOT_TRIBE_ORDER,
  PLACE_BY_ID,
  SAMPLES,
  SCENE_PLACES,
  TRIBE_STYLES,
  getPlaceCoord,
  getPlaceName,
  verseText,
} from '../ui/data';
import { appendPlaceLinkedText, renderContentParagraphs, type PlaceLinkHandler } from '../ui/contentRenderer';
import { store, type TabId } from '../ui/store';
import { MapView } from '../map/MapView';
import { SCENES, getSceneCamera, type SceneDef } from './scenes';

const REQUIRED_STORY_LANDMARKS: Record<number, readonly string[]> = {
  1: ['place-shihor', 'place-lebo-hamath'],
  2: ['place-medeba', 'place-mahanaim', 'place-arnon'],
  3: ['place-hebron', 'place-gilgal', 'place-kadesh-barnea'],
  4: ['place-edom', 'place-wilderness-of-zin', 'place-brook-of-egypt'],
  5: ['place-jericho', 'place-tappuah-ephraim'],
  10: ['place-jericho', 'place-bethel', 'place-hinnom', 'place-jerusalem', 'place-en-rogel'],
  12: ['place-jokneam-stream'],
  14: ['place-hosah', 'place-achzib-asher'],
  16: ['place-leshem'],
  18: ['place-timnath-serah', 'place-shiloh'],
  19: [
    'place-kedesh-naphtali',
    'place-shechem',
    'place-hebron',
    'place-bezer',
    'place-ramoth-gilead',
    'place-golan',
    'place-jericho',
    'place-jordan',
  ],
  20: [
    'place-kedesh-naphtali',
    'place-shechem',
    'place-hebron',
    'place-bezer',
    'place-ramoth-gilead',
    'place-golan',
  ],
};

const LOT_CN = ['一', '二', '三', '四', '五', '六', '七'];

function sceneStageKicker(scene: number): string {
  if (scene === 1) return '分地之前・未得之地';
  if (scene === 2) return '河東授地';
  if (scene >= 3 && scene <= 5) return '吉甲初分';
  if (scene >= 6 && scene <= 9) return '示羅重測・勘地立冊';
  if (scene >= 10 && scene <= 16) return `示羅七鬮・第${LOT_CN[scene - 10]}鬮`;
  if (scene === 17) return '示羅七鬮・總覽';
  if (scene === 18) return '分地完成・約書亞分地';
  if (scene === 19) return '六座逃城';
  if (scene === 20) return '利未四十八城';
  return '結語・全地分畢';
}

function buildSurveyMiniIcon(): HTMLElement {
  const svg = svgEl('svg', { width: 108, height: 64, viewBox: '0 0 108 64', 'aria-hidden': 'true' });
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 3; c++) {
      svg.append(svgEl('circle', { cx: 8 + c * 9, cy: 6 + r * 8.5, r: 2.5, fill: '#22252a' }));
    }
  }
  svg.append(
    svgEl('path', { d: 'M38,26 L44,32 L38,38', fill: 'none', stroke: '#575b63', 'stroke-width': '1.8', 'stroke-linecap': 'round' }),
  );
  const spread: Array<[number, number]> = [
    [60, 12], [75, 9], [92, 16], [56, 28], [72, 26], [88, 30], [64, 44], [80, 42], [95, 48], [68, 56],
  ];
  for (const [x, y] of spread) {
    svg.append(svgEl('circle', { cx: x, cy: y, r: 2.5, fill: '#22252a' }));
  }
  return el(
    'div',
    { className: 'jld-survey-card' },
    svg,
    el('p', null, '七個支派各三人，共二十一人（人停的位置只是示意）'),
  );
}

/**
 * 渲染左欄「翻開的冊子」元件：純依 revealedCount (0..7) 計算。
 * 第 8 幕（revealedCount === 0）7 格全為素灰、無編號、無支派名。
 * 第 10–16 幕依序翻色顯示支派名＋鬮次＋經節。
 */
function buildBookSpread(revealedCount: number, folded = false): HTMLElement {
  const makeCell = (lotIdx: number) => {
    const isRevealed = lotIdx < revealedCount;
    if (!isRevealed) {
      return el(
        'div',
        { className: 'jld-book-cell' },
        el('div', { className: 'jld-book-cell-lines', 'aria-hidden': 'true' },
          el('span'),
          el('span'),
          el('span'),
        ),
      );
    }
    const id = LOT_TRIBE_ORDER[lotIdx];
    const st = TRIBE_STYLES[id];
    return el(
      'div',
      {
        className: 'jld-book-cell',
        style: `background: ${st.fill}; border-color: ${st.stroke}; color: ${st.badgeText};`,
      },
      el('div', { className: 'jld-book-cell-title' }, `${st.name} `, el('span', { style: 'font-weight: 500; font-size: 12px;' }, `第${LOT_CN[lotIdx]}鬮`)),
      el('div', { className: 'jld-book-cell-sub' }, st.refs[0]),
    );
  };

  return el(
    'div',
    { className: `jld-book-spread${folded ? ' is-folded' : ''}` },
    el('div', { className: 'jld-book-page' }, makeCell(0), makeCell(1), makeCell(2), makeCell(3)),
    el('div', { className: 'jld-book-page' }, makeCell(4), makeCell(5), makeCell(6)),
  );
}

export class StoryController {
  readonly root: HTMLElement;
  private mapView: MapView;
  private streamEl: HTMLElement;
  private sceneEls: HTMLElement[] = [];
  private scenePlacesEl: HTMLElement;
  private lastScenePlacesKey = '';
  private currentScene = 1;
  private currentProgress = 0;
  private rafPending = false;
  private sceneMetrics: Array<{ top: number; height: number }> | null = null;
  private cachedMapBottom = 0;
  private lastScrollYForClear = 0;
  private onJumpToWorkbench: (tab?: TabId) => void;

  constructor(
    onOpenVersion: () => void,
    onJumpToWorkbench: (tab?: TabId) => void,
  ) {
    this.onJumpToWorkbench = onJumpToWorkbench;
    this.scenePlacesEl = el('div', { className: 'jld-scene-places', hidden: true, 'aria-label': '本幕地名' });
    this.mapView = new MapView('story', {
      onOpenVersion,
      onStoryPlaceSummary: (info) => this.updateScenePlacesBar(info),
    });
    this.streamEl = el('div', { className: 'jld-story-stream' });

    for (const def of SCENES) {
      const node = this.buildSceneElement(def);
      this.sceneEls.push(node);
      this.streamEl.append(node);
    }

    const mapCol = el('div', { className: 'jld-story-map-col' }, this.mapView.root, this.scenePlacesEl);
    this.root = el('section', { className: 'jld-story', id: 'story-section', 'aria-label': '開場故事：分地的二十一幕' },
      this.streamEl,
      mapCol,
    );

    const invalidateMetrics = () => {
      this.sceneMetrics = null;
    };
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(invalidateMetrics);
      ro.observe(this.streamEl);
      ro.observe(this.mapView.root);
    }
    this.streamEl.addEventListener('toggle', invalidateMetrics, { capture: true });
    // 字型與圖片載入完會改變各幕高度（手機上尤其慢），載入後重量一次。
    const refreshAfterLoad = () => {
      invalidateMetrics();
      this.handleScroll();
    };
    window.addEventListener('load', refreshAfterLoad, { once: true });
    document.fonts?.ready.then(refreshAfterLoad).catch(() => {});
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    window.addEventListener('resize', () => {
      invalidateMetrics();
      this.handleScroll();
    }, { passive: true });
    document.addEventListener(
      'pointerdown',
      (e) => {
        const t = e.target as HTMLElement | null;
        if (!t?.closest('.jld-place-ref, .jld-edge-pill')) {
          this.mapView.clearHighlight();
        }
      },
      { passive: true },
    );
    document.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t?.closest('.jld-place-ref, .jld-edge-pill')) {
        this.mapView.clearHighlight();
      }
    });
  }

  private buildSceneElement(def: SceneDef): HTMLElement {
    const head = el(
      'div',
      { className: 'jld-scene-meta' },
      el('span', { className: 'jld-scene-kicker' }, sceneStageKicker(def.scene)),
      el('span', null, def.refRange),
      el('span', null, def.title),
    );

    const handlePlaceLink: PlaceLinkHandler = (placeId, mode) => {
      if (mode === 'leave') {
        this.mapView.clearHighlight();
      } else {
        this.lastScrollYForClear = window.scrollY;
        this.mapView.highlightPlace(placeId, mode === 'tap' ? 'tap' : 'hover');
      }
    };

    const bodyParts: HTMLElement[] = [];

    // 第 10–16 幕鬮次膠囊＋7 點進度
    if (def.scene >= 10 && def.scene <= 16) {
      const lotIdx = def.scene - 10;
      const dots = LOT_TRIBE_ORDER.map((id, i) =>
        el('span', {
          className: `jld-lot-dot${i <= lotIdx ? ' is-filled' : ''}`,
          style: i <= lotIdx ? `background: ${TRIBE_STYLES[id].fill};` : '',
        }),
      );
      bodyParts.push(
        el('div', { className: 'jld-lot-bar' },
          el('span', { className: 'jld-lot-badge' }, `第${LOT_CN[lotIdx]}鬮`),
          el('span', { className: 'jld-lot-dots', 'aria-hidden': 'true' }, ...dots),
        ),
      );
    }

    const sceneMentionPairs: Array<{ name: string; placeId: string }> = [];
    for (const sp of SCENE_PLACES.get(def.id) ?? []) {
      sceneMentionPairs.push({ name: getPlaceName(sp.placeId), placeId: sp.placeId });
      const meta = PLACE_BY_ID.get(sp.placeId);
      for (const a of meta?.aliases ?? []) {
        sceneMentionPairs.push({ name: a, placeId: sp.placeId });
      }
    }

    // 主引經文（完整和合本，絕不以……裁剪；地名加 10.3 虛底線連動地圖）
    for (const vk of def.verseKeys) {
      const txt = verseText(vk);
      if (txt) {
        const vp = el('p', { className: 'jld-verse-display' });
        appendPlaceLinkedText(vp, txt, sceneMentionPairs, handlePlaceLink, { sceneId: def.id, verseRef: vk });
        bodyParts.push(
          el('div', null,
            vp,
            el('p', { className: 'jld-verse-display-ref' }, vk),
          ),
        );
      }
    }

    // 較長段落的其餘經文收進展開鈕（展開即讀整節，一樣可連動）
    if (def.extraVerseKeys?.length) {
      const extraRows: HTMLElement[] = [];
      for (const vk of def.extraVerseKeys) {
        const txt = verseText(vk);
        if (!txt) continue;
        const p = el('p', { className: 'jld-verse-more-item' });
        appendPlaceLinkedText(p, txt, sceneMentionPairs, handlePlaceLink, { sceneId: def.id, verseRef: vk });
        p.append(el('span', { className: 'jld-verse-more-ref' }, vk));
        extraRows.push(p);
      }
      if (extraRows.length) {
        bodyParts.push(
          el('details', { className: 'jld-verse-more' },
            el('summary', null, `展開同段相關經文（${extraRows.length} 節）`),
            el('div', { className: 'jld-verse-more-body' }, ...extraRows),
          ),
        );
      }
    }

    // 第 6 幕：七支派中性名牌
    if (def.scene === 6) {
      bodyParts.push(
        el('div', { className: 'jld-tribe-chips' },
          ...LOT_TRIBE_ORDER.map((id) => el('span', { className: 'jld-tribe-chip' }, TRIBE_STYLES[id].name)),
        ),
      );
    }

    // 第 7 幕：7×3 示意小圖
    if (def.scene === 7) {
      bodyParts.push(buildSurveyMiniIcon());
    }

    // 第 8 幕：翻開的冊子（七分同色無名）
    if (def.scene === 8) {
      bodyParts.push(buildBookSpread(0, false));
    }

    // 第 9 幕：收合帶往示羅
    if (def.scene === 9) {
      bodyParts.push(buildBookSpread(0, true));
    }

    // 第 10–16 幕：翻開的冊子逐格翻色
    if (def.scene >= 10 && def.scene <= 16) {
      bodyParts.push(buildBookSpread(def.scene - 9, false));
    }

    // 第 17 幕：七鬮結果總覽表
    if (def.scene === 17) {
      const tbody = el('tbody');
      LOT_TRIBE_ORDER.forEach((id, i) => {
        const st = TRIBE_STYLES[id];
        const tr = el('tr', null,
          el('td', null, `第${LOT_CN[i]}鬮`),
          el('td', null,
            el('button', {
              type: 'button',
              className: 'jld-link-btn',
              title: `在地圖上看${st.name}`,
              'data-story-tribe': id,
            },
              el('span', {
                style: `display:inline-block;width:10px;height:10px;border-radius:2px;background:${st.fill};margin-right:6px;`,
              }),
              st.name,
            ),
          ),
          el('td', null, st.refs[0]),
          el('td', null, st.drawType),
        );
        tr.querySelector('button')?.addEventListener('click', () => {
          this.mapView.focusStoryTribe(id);
        });
        tbody.append(tr);
      });
      bodyParts.push(
        el('h2', { style: 'margin: 4px 0 0; font-family: var(--jld-font-serif); font-size: 24px;' }, '七鬮的結果'),
        el('div', { className: 'jld-table-wrap' },
          el('table', { className: 'jld-table' },
            el('thead', null, el('tr', null, el('th', null, '鬮次'), el('th', null, '支派'), el('th', null, '經節'), el('th', null, '地圖上怎麼畫'))),
            tbody,
          ),
        ),
      );
    }

    // 第 19 幕：六座逃城清單
    if (def.scene === 19) {
      const west = SAMPLES.refuges.filter((r) => r.bank === '河西').map((r) => SAMPLES.leviteCities.find((c) => c.placeId === r.placeId)?.name).join('、');
      const east = SAMPLES.refuges.filter((r) => r.bank === '河東').map((r) => SAMPLES.leviteCities.find((c) => c.placeId === r.placeId)?.name).join('、');
      bodyParts.push(
        el('dl', { className: 'jld-dl' },
          el('dt', null, '河西三城'), el('dd', null, `${west}（書20:7）`),
          el('dt', null, '河東三城'), el('dd', null, `${east}（書20:8）`),
        ),
      );
    }

    // 第 20 幕：利未四組表
    if (def.scene === 20) {
      const tbody = el('tbody', null,
        ...Object.entries(CLAN_META).map(([, m]) =>
          el('tr', null,
            el('td', null, el('span', { style: `color:${m.color};font-weight:700;margin-right:6px;` }, m.symbolChar), m.label),
            el('td', null, `${m.count} 座`),
          ),
        ),
      );
      bodyParts.push(
        el('div', { className: 'jld-table-wrap' },
          el('table', { className: 'jld-table' },
            el('thead', null, el('tr', null, el('th', null, '宗族'), el('th', null, '城邑座數'))),
            tbody,
          ),
        ),
      );
    }

    // 導讀文字（全部來自 content.json；內文地名亦可連動地圖）
    if (CONTENT[def.contentId]) {
      bodyParts.push(renderContentParagraphs(CONTENT[def.contentId], undefined, handlePlaceLink, { sceneId: def.id, cardId: def.contentId }));
    }

    // 第 21 幕結尾工作台快速入口
    if (def.scene === 21) {
      const btnSplit = el('button', { type: 'button', className: 'jld-btn jld-btn--primary' }, '土地怎麼分');
      const btnLive = el('button', { type: 'button', className: 'jld-btn' }, '人怎麼住');
      const btnTaken = el('button', { type: 'button', className: 'jld-btn' }, '實際取得多少');
      btnSplit.addEventListener('click', () => this.onJumpToWorkbench('split'));
      btnLive.addEventListener('click', () => this.onJumpToWorkbench('live'));
      btnTaken.addEventListener('click', () => this.onJumpToWorkbench('taken'));
      bodyParts.push(el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;' }, btnSplit, btnLive, btnTaken));
    }

    // 10.6 移除 21 格進度條，只留下一幕預告與「直接進地圖 →」
    const skipBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--ghost jld-btn--sm' }, '直接進地圖 →');
    skipBtn.addEventListener('click', () => this.onJumpToWorkbench());

    const foot = el(
      'div',
      { className: 'jld-scene-foot' },
      el('div', { className: 'jld-scene-foot-row' },
        el('span', null, `↓ 下一幕：${def.nextHint}`),
        skipBtn,
      ),
    );

    return el(
      'article',
      {
        id: def.id,
        className: `jld-scene${def.longScrub ? ' is-scrub-long' : ''}`,
        'data-scene': String(def.scene),
      },
      el('div', { style: 'display:flex;flex-direction:column;gap:14px;' }, head, ...bodyParts),
      foot,
    );
  }

  private handleScroll = () => {
    if (Math.abs(window.scrollY - this.lastScrollYForClear) > 10) {
      this.mapView.clearHighlight();
      this.lastScrollYForClear = window.scrollY;
    }
    if (this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      this.updateFromScroll();
    });
  };

  private ensureSceneMetrics() {
    const sy = window.scrollY;
    const mapColRect = (this.mapView.root.parentElement ?? this.mapView.root).getBoundingClientRect();
    this.cachedMapBottom = mapColRect.bottom;
    this.sceneMetrics = this.sceneEls.map((elNode) => {
      const r = elNode.getBoundingClientRect();
      return { top: sy + r.top, height: r.height };
    });
  }

  /**
   * 依當前捲動位置純計算目前幕次與進度 [0, 1]，無任何累加旗標。
   */
  updateFromScroll() {
    if (!this.sceneEls.length) return;
    const isMobilePortrait = window.innerWidth < 1024 && !(window.innerHeight <= 460 && window.innerWidth > window.innerHeight);
    if (!this.sceneMetrics) {
      this.ensureSceneMetrics();
    }
    const sy = window.scrollY;
    const mapCol = this.mapView.root.parentElement ?? this.mapView.root;
    this.cachedMapBottom = mapCol.getBoundingClientRect().bottom;
    const stickyH = mapCol.clientHeight;
    const triggerY = isMobilePortrait ? Math.max(this.cachedMapBottom, 52 + stickyH) + 16 : Math.max(120, window.innerHeight * 0.58);
    const triggerAbsY = sy + triggerY;

    let activeIdx = 0;
    let metrics = this.sceneMetrics!;
    for (let i = 0; i < metrics.length; i++) {
      if (metrics[i].top <= triggerAbsY) activeIdx = i;
    }
    // 總監 2026-12-03：手機實機上字型、圖片晚載入後各幕位置會變，快取沒失效時地圖停在舊幕不跟著動。
    // 每次只量目前幕與下一幕兩個元素，和快取差超過 4 px 就整批重量。
    const stale = [activeIdx, activeIdx + 1].some((i) => {
      const el = this.sceneEls[i];
      const cached = metrics[i];
      return el && cached && Math.abs(sy + el.getBoundingClientRect().top - cached.top) > 4;
    });
    if (stale) {
      this.ensureSceneMetrics();
      metrics = this.sceneMetrics!;
      activeIdx = 0;
      for (let i = 0; i < metrics.length; i++) {
        if (metrics[i].top <= triggerAbsY) activeIdx = i;
      }
    }

    const m = metrics[activeIdx];
    const startAbs = activeIdx === 0 ? Math.max(m.top, triggerY) : m.top;
    const endAbs =
      activeIdx === 0 && metrics[1]
        ? Math.max(startAbs + 120, metrics[1].top)
        : m.top + Math.max(120, m.height - 80);
    const rawProgress = (triggerAbsY - startAbs) / Math.max(120, endAbs - startAbs);
    const progress = Math.max(0, Math.min(1, rawProgress));
    const sceneNum = activeIdx + 1;

    this.applySceneState(sceneNum, progress);
  }

  /**
   * 供直達網址或測試直接設定特定幕次與進度。
   */
  applySceneState(sceneNum: number, progress: number) {
    const def = SCENES[sceneNum - 1] ?? SCENES[0];
    const changedScene = sceneNum !== this.currentScene;
    const prevIdx = this.currentScene - 1;
    this.currentScene = sceneNum;
    this.currentProgress = progress;

    if (changedScene || !this.sceneEls[sceneNum - 1]?.classList.contains('is-active')) {
      if (this.sceneEls[prevIdx]) this.sceneEls[prevIdx].classList.remove('is-active');
      for (let i = 0; i < this.sceneEls.length; i++) {
        this.sceneEls[i].classList.toggle('is-active', i === sceneNum - 1);
      }
    }

    const mentionedPlaceIds = (SCENE_PLACES.get(def.id) ?? []).map((p) => p.placeId);
    const mainVerseKeys = new Set(def.verseKeys);
    const extraVerseKeys = new Set(def.extraVerseKeys ?? []);
    const sceneEl = this.sceneEls[sceneNum - 1];
    const mainLinks = sceneEl?.querySelectorAll<HTMLElement>('.jld-verse-display [data-place-ref]');
    const extraLinks = sceneEl?.querySelectorAll<HTMLElement>('.jld-verse-more-item [data-place-ref]');
    const scenePlaces = SCENE_PLACES.get(def.id) ?? [];
    const requiredPlaceIds = [...new Set([
      ...scenePlaces.filter(place => mainVerseKeys.has(place.firstRef)).map(place => place.placeId),
      ...Array.from(mainLinks ?? [], link => link.dataset.placeRef!).filter(Boolean),
      ...(REQUIRED_STORY_LANDMARKS[sceneNum] ?? []),
      ...scenePlaces.filter(place => extraVerseKeys.has(place.firstRef)).map(place => place.placeId),
      ...Array.from(extraLinks ?? [], link => link.dataset.placeRef!).filter(Boolean),
    ])];
    const activeCam = getSceneCamera(def, window.innerWidth < 1024, progress);
    this.mapView.renderStory({
      scene: sceneNum,
      progress,
      camera: activeCam,
      mentionedPlaceIds,
      requiredPlaceIds,
    });

    if (changedScene) {
      this.mapView.clearHighlight();
      store.patch({ storyScene: sceneNum, storyProgress: progress });
      // 無障礙動態朗讀：純依幕次計算，確保從第 10 幕往回捲到第 8／9 幕時不殘留已揭曉支派名
      if (sceneNum === 8) {
        store.announce('第 8 幕：冊子上的七分，尚未拈鬮，沒有支派名字。');
      } else if (sceneNum === 9) {
        store.announce('第 9 幕：二十一個人帶著冊子回到示羅，準備拈鬮。');
      } else if (sceneNum === 7) {
        store.announce('第 7 幕：二十一個人從示羅分頭走遍那地。');
      } else {
        store.announce(`第 ${sceneNum} 幕：${def.title}`);
      }
    } else {
      // keep store progress in sync quietly
      store.get().storyProgress = progress;
    }
  }

  private updateScenePlacesBar(info: {
    scene: number;
    labelledPlaceIds: ReadonlySet<string>;
    requiredPlaceIds: readonly string[];
  }) {
    const missing = [
      ...new Set(
        info.requiredPlaceIds.filter((pid) => Boolean(getPlaceCoord(pid)) && !info.labelledPlaceIds.has(pid)),
      ),
    ];
    const key = `${info.scene}:${missing.join(',')}`;
    if (key === this.lastScenePlacesKey) return;
    this.lastScenePlacesKey = key;
    if (missing.length === 0) {
      this.scenePlacesEl.replaceChildren();
      this.scenePlacesEl.hidden = true;
      this.mapView.syncSvgScale();
      return;
    }
    const chips = missing.map((pid) => {
      const btn = el(
        'button',
        {
          type: 'button',
          className: 'jld-scene-place-chip',
          'data-place-ref': pid,
          title: '在地圖上標出位置',
        },
        getPlaceName(pid),
      );
      btn.addEventListener('click', () => {
        this.mapView.highlightPlace(pid, 'tap');
      });
      return btn;
    });
    this.scenePlacesEl.replaceChildren(
      el('span', { className: 'jld-scene-places-title' }, '本幕地名'),
      el('div', { className: 'jld-scene-places-list' }, ...chips),
    );
    this.scenePlacesEl.hidden = false;
    this.mapView.syncSvgScale();
  }

  scrollToScene(sceneNum: number) {
    const target = this.sceneEls[Math.max(0, Math.min(SCENES.length - 1, sceneNum - 1))];
    if (!target) return;
    const isMobilePortrait = window.innerWidth < 1024 && !(window.innerHeight <= 460 && window.innerWidth > window.innerHeight);
    const mapColH = this.mapView.root.parentElement?.getBoundingClientRect().height ?? this.mapView.root.getBoundingClientRect().height;
    const offset = isMobilePortrait ? (52 + mapColH + 12) : 64;
    const y = window.scrollY + target.getBoundingClientRect().top - offset;
    window.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
    this.updateFromScroll();
  }

  getState() {
    return { scene: this.currentScene, progress: this.currentProgress };
  }
}
