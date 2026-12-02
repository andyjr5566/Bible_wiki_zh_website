import { el } from './dom';
import {
  CLAN_META,
  CONTENT,
  GEOM,
  LOT_TRIBE_ORDER,
  MODERN_NATURAL_NAMES,
  PLACE_BY_ID,
  SAMPLES,
  TAKEN_RECORDS,
  TAKEN_REGIONAL_RECORDS,
  TRIBE_STYLES,
  entryUrl,
  entryUrlForId,
  getPlaceCoord,
  verseText,
} from './data';
import { formatInnerQuotes, renderContentParagraphs, type PlaceLinkHandler } from './contentRenderer';
import { renderKanahCard, renderReferenceBoundaryCard, renderPlaceCard, renderTribeCard } from './Cards';
import { store, type StepperStage, type TabId } from './store';
import { MapView } from '../map/MapView';
import type { Clan } from '../data/types';

interface SearchEntry {
  kind: 'place' | 'tribe' | 'segment';
  id: string;
  label: string;
  sub: string;
  aliases?: string;
}

const LOT_CN = ['一', '二', '三', '四', '五', '六', '七'];

const STEPPER_ITEMS: Array<{ id: StepperStage; label: string }> = [
  { id: 'east', label: '書13 河東' },
  { id: 'gilgal', label: '書14–17 吉甲' },
  { id: 'shiloh', label: '書18–19 示羅七鬮' },
  { id: 'timnath', label: '書19:49 亭拿西拉' },
  { id: 'refuge', label: '書20 逃城' },
  { id: 'levite', label: '書21 利未人的城' },
];

const EPISODES = [
  { cardId: 'episode-caleb', title: '迦勒求得希伯崙（書14:6–15）', type: '事件', entry: '迦勒求得希伯崙' },
  { cardId: 'episode-zelophehad', title: '西羅非哈的女兒（書17:3–6）', type: '事件', entry: '西羅非哈的女兒' },
  { cardId: 'episode-joseph-complaint', title: '約瑟子孫嫌地少與鐵車（書17:14–18）', type: '事件', entry: '約瑟子孫嫌地少' },
  { cardId: 'episode-timnath-serah', title: '約書亞得亭拿西拉（書19:49–51）', type: '事件', entry: '約書亞最後分得地業' },
  { cardId: 'episode-transjordan-num32', title: '河東兩個半支派與民32（書13:8–33）', type: '事件', entry: '兩支派半求河東之地為業' },
];

export class Workbench {
  readonly root: HTMLElement;
  private mapView: MapView;
  private panelEl: HTMLElement;
  private tabButtons: Record<TabId, HTMLButtonElement>;
  private searchWrap: HTMLElement;
  private searchInput: HTMLInputElement;
  private searchList: HTMLElement;
  private searchEntries: SearchEntry[];
  private onOpenVersion: () => void;
  private onReplayCh18: () => void;
  private lastTabRendered: TabId | null = null;
  private lastPlaceRendered: string | null = null;

  constructor(onOpenVersion: () => void, onReplayCh18: () => void) {
    this.onOpenVersion = onOpenVersion;
    this.onReplayCh18 = onReplayCh18;

    this.mapView = new MapView('workbench', {
      onSelectPlace: (placeId, name) => {
        store.selectPlace(placeId, name);
        this.focusPlaceOnMap(placeId);
      },
      onSelectTribe: (tribeId, name) => store.selectTribe(tribeId, name),
      onSelectSegment: (segmentId, name) => store.selectSegment(segmentId, name),
      onOpenVersion: () => this.onOpenVersion(),
    });

    this.tabButtons = {
      split: this.makeTabButton('split', '土地怎麼分'),
      live: this.makeTabButton('live', '人怎麼住'),
      taken: this.makeTabButton('taken', '實際取得多少'),
    };

    const mobileSearchToggle = el('button', {
      type: 'button',
      className: 'jld-btn jld-btn--sm jld-search-mobile-btn',
      'aria-expanded': 'false',
      'aria-label': '展開地名搜尋框',
    }, '找地名');

    const tabList = el('div', { className: 'jld-tabs', role: 'tablist', 'aria-label': '地圖分頁' },
      this.tabButtons.split,
      this.tabButtons.live,
      this.tabButtons.taken,
      mobileSearchToggle,
    );

    tabList.addEventListener('keydown', (e) => {
      const order: TabId[] = ['split', 'live', 'taken'];
      const idx = order.indexOf(store.get().tab);
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = order[(idx + 1) % 3];
        store.setTab(next);
        this.tabButtons[next].focus();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = order[(idx + 2) % 3];
        store.setTab(prev);
        this.tabButtons[prev].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        store.setTab(order[0]);
        this.tabButtons[order[0]].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        store.setTab(order[2]);
        this.tabButtons[order[2]].focus();
      }
    });

    this.searchEntries = this.buildSearchIndex();
    this.searchInput = el('input', {
      type: 'search',
      id: 'jld-wb-search',
      className: 'jld-search-input',
      placeholder: '找地名或支派（如：基色、底璧）',
      'aria-label': '找地名或支派',
      autocomplete: 'off',
    });
    this.searchList = el('div', { className: 'jld-search-list', hidden: true, role: 'listbox' });

    this.searchWrap = el('div', { className: 'jld-search-wrap' }, this.searchInput, this.searchList);
    mobileSearchToggle.addEventListener('click', () => {
      const open = this.searchWrap.classList.toggle('is-mobile-open');
      mobileSearchToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) this.searchInput.focus();
    });
    this.bindSearch();

    const skipToMapLink = el('a', {
      href: '#workbench-map-region',
      className: 'jld-wb-skip-map',
    }, '直接跳到地圖');
    skipToMapLink.addEventListener('click', (e) => {
      e.preventDefault();
      const firstMapControl = this.mapView.root.querySelector<HTMLElement>(
        '.jld-map-svg [tabindex="0"], .jld-zoom-btn, .jld-map-version-btn',
      );
      if (firstMapControl) firstMapControl.focus();
      else document.getElementById('workbench-map-region')?.focus();
    });

    const tabBar = el('div', { className: 'jld-tabbar' }, skipToMapLink, tabList, this.searchWrap);
    this.panelEl = el('div', { className: 'jld-workbench-panel' });
    const mapCol = el('div', { className: 'jld-workbench-map-col', id: 'workbench-map-region', tabindex: '-1' }, this.mapView.root);

    this.root = el(
      'section',
      { className: 'jld-workbench', id: 'workbench-section', 'aria-label': '互動地圖' },
      tabBar,
      el('div', { className: 'jld-workbench-grid' }, this.panelEl, mapCol),
    );

    const syncTabbarHeight = () => {
      const h = Math.ceil(tabBar.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--jld-tabbar-real-h', `${h}px`);
      }
    };
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(syncTabbarHeight).observe(tabBar);
    }
    requestAnimationFrame(syncTabbarHeight);

    this.panelEl.addEventListener('scroll', () => this.mapView.clearHighlight(), { passive: true });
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

    store.subscribe(() => this.sync());
    this.sync();
  }

  private makeTabButton(id: TabId, label: string): HTMLButtonElement {
    const btn = el('button', {
      type: 'button',
      role: 'tab',
      id: `tab-btn-${id}`,
      className: 'jld-tab',
      'aria-selected': 'false',
    }, label);
    btn.addEventListener('click', () => store.setTab(id));
    return btn;
  }

  private buildSearchIndex(): SearchEntry[] {
    const list: SearchEntry[] = [
      { kind: 'segment', id: 'seg-kanah-03', label: '加拿河', sub: '以法蓮・瑪拿西之間', aliases: '瓦迪卡納 Wadi Qana' },
    ];
    const seen = new Set<string>();
    for (const [natId, nat] of Object.entries(GEOM.natural)) {
      const pid = nat.placeIds[0] ?? natId;
      seen.add(pid);
      const modern = MODERN_NATURAL_NAMES[natId] ?? [];
      const aliases = [...modern, ...(nat.aliases ?? [])].join(' ');
      list.push({
        kind: 'place',
        id: pid,
        label: nat.name,
        sub: modern.length ? `地形・今稱${modern[0]}` : '自然地形',
        aliases,
      });
    }
    for (const [id, gp] of Object.entries(GEOM.places)) {
      if (seen.has(id)) continue;
      if (!gp.placed || gp.lon === null || gp.lat === null) continue;
      seen.add(id);
      const spec = PLACE_BY_ID.get(id);
      list.push({
        kind: 'place',
        id,
        label: gp.name,
        sub: id === 'place-gezer' ? '以法蓮・利未城' : id === 'place-debir' ? '猶大・亞倫子孫' : (gp.category ?? '地標'),
        aliases: [...(gp.aliases ?? []), ...(spec?.aliases ?? [])].join(' '),
      });
    }
    for (const lev of SAMPLES.leviteCities) {
      if (seen.has(lev.placeId)) continue;
      seen.add(lev.placeId);
      const donors = lev.donors.map((d) => TRIBE_STYLES[d]?.name ?? d).join('、');
      list.push({ kind: 'place', id: lev.placeId, label: lev.name, sub: `${donors}・${lev.ref}` });
    }
    for (const [id, st] of Object.entries(TRIBE_STYLES)) {
      list.push({ kind: 'tribe', id, label: st.name, sub: st.stage });
    }
    return list;
  }

  private bindSearch() {
    const updateDropdown = () => {
      const q = this.searchInput.value.trim();
      if (!q) {
        this.searchList.hidden = true;
        return;
      }
      const ql = q.toLowerCase();
      const scoreHit = (e: SearchEntry) => {
        const lbl = e.label.toLowerCase();
        if (lbl === ql) return 0;
        if (lbl.startsWith(ql)) return 1;
        if (lbl.includes(ql)) return 2;
        if ((e.aliases ?? '').toLowerCase().includes(ql)) return 3;
        if (e.sub.toLowerCase().includes(ql)) return 4;
        return 9;
      };
      const hits = this.searchEntries
        .map((e) => ({ e, s: scoreHit(e) }))
        .filter((x) => x.s < 9)
        .sort((a, b) => a.s - b.s)
        .slice(0, 12)
        .map((x) => x.e);
      if (!hits.length) {
        this.searchList.replaceChildren(el('div', { style: 'padding:8px 10px;font-size:13px;color:var(--jld-ink-3);' }, '沒有相符的地名或支派'));
        this.searchList.hidden = false;
        return;
      }
      this.searchList.replaceChildren(
        ...hits.map((h) => {
          const item = el('button', { type: 'button', className: 'jld-search-item', role: 'option' },
            el('span', { style: 'font-weight:700;' }, h.label),
            el('span', { style: 'font-size:12px;color:var(--jld-ink-3);' }, h.sub),
          );
          item.addEventListener('click', () => {
            this.searchList.hidden = true;
            this.searchInput.value = h.label;
            if (h.kind === 'place') {
              store.selectPlace(h.id, h.label);
              this.focusPlaceOnMap(h.id);
            } else if (h.kind === 'tribe') {
              store.selectTribe(h.id, h.label);
            } else {
              store.selectSegment(h.id, h.label);
            }
          });
          return item;
        }),
      );
      this.searchList.hidden = false;
    };

    this.searchInput.addEventListener('input', updateDropdown);
    this.searchInput.addEventListener('focus', updateDropdown);
    this.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.searchList.hidden = true;
      } else if (e.key === 'ArrowDown' && !this.searchList.hidden) {
        e.preventDefault();
        this.searchList.querySelector<HTMLElement>('.jld-search-item')?.focus();
      }
    });
    this.searchList.addEventListener('keydown', (e) => {
      const items = [...this.searchList.querySelectorAll<HTMLElement>('.jld-search-item')];
      const idx = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown' && items.length) {
        e.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (e.key === 'ArrowUp' && items.length) {
        e.preventDefault();
        if (idx <= 0) this.searchInput.focus();
        else items[idx - 1]?.focus();
      } else if (e.key === 'Escape') {
        this.searchList.hidden = true;
        this.searchInput.focus();
      }
    });
    document.addEventListener('click', (e) => {
      if (!this.searchInput.contains(e.target as Node) && !this.searchList.contains(e.target as Node)) {
        this.searchList.hidden = true;
      }
    });
  }

  focusPlaceOnMap(placeId: string) {
    const coord = getPlaceCoord(placeId);
    if (!coord) return;
    const isMobile = window.innerWidth < 1024;
    if (isMobile) {
      // 手機選城自動拉近到方圓約 40–60 公里（0.6° 緯度跨度），對照 design/phone-taken.png
      const [lon, lat] = coord;
      this.mapView.focusBbox([lat - 0.25, lon - 0.30, lat + 0.32, lon + 0.45], false);
    } else {
      this.mapView.focusPointIfOutOfView(coord[0], coord[1]);
    }
  }

  private sync() {
    const s = store.get();

    for (const id of ['split', 'live', 'taken'] as const) {
      const active = s.tab === id;
      this.tabButtons[id].setAttribute('aria-selected', active ? 'true' : 'false');
      this.tabButtons[id].setAttribute('tabindex', active ? '0' : '-1');
    }

    const placeJustChanged = s.selectedPlaceId !== this.lastPlaceRendered;
    const tabJustChanged = this.lastTabRendered !== null && this.lastTabRendered !== s.tab;
    this.lastPlaceRendered = s.selectedPlaceId;
    this.lastTabRendered = s.tab;

    if (s.selectedPlaceId && (placeJustChanged || tabJustChanged)) {
      this.focusPlaceOnMap(s.selectedPlaceId);
    }

    const openLayers = new Set<string>();
    for (const d of this.panelEl.querySelectorAll<HTMLDetailsElement>('details[data-layer][open]')) {
      const key = d.dataset.layer;
      if (key) openLayers.add(key);
    }

    const panelNodes: HTMLElement[] = [];

    if (s.tab === 'split') {
      panelNodes.push(...this.buildSplitPanel(s));
    } else if (s.tab === 'live') {
      panelNodes.push(...this.buildLivePanel(s));
    } else {
      panelNodes.push(...this.buildTakenPanel(s));
    }

    this.panelEl.replaceChildren(...panelNodes);
    for (const key of openLayers) {
      const d = this.panelEl.querySelector<HTMLDetailsElement>(`details[data-layer="${key}"]`);
      if (d) d.open = true;
    }

    this.mapView.renderWorkbench(s);
  }

  private buildSplitPanel(s: ReturnType<typeof store.get>): HTMLElement[] {
    const nodes: HTMLElement[] = [];

    const stepper = el('div', { className: 'jld-stepper', role: 'group', 'aria-label': '分地階段' },
      ...STEPPER_ITEMS.map((item) => {
        const btn = el('button', {
          type: 'button',
          className: `jld-step-pill${s.stepperStage === item.id ? ' is-active' : ''}`,
        }, item.label);
        btn.addEventListener('click', () => {
          store.patch({ stepperStage: item.id });
          if (item.id === 'timnath') store.selectPlace('place-timnath-serah', '亭拿西拉');
          if (item.id === 'refuge') store.setTab('live');
          if (item.id === 'levite') store.setTab('live');
        });
        return btn;
      }),
    );
    nodes.push(stepper);

    if (s.stepperStage === 'shiloh') {
      const lotPills = LOT_TRIBE_ORDER.map((id, i) => {
        const st = TRIBE_STYLES[id];
        const btn = el('button', {
          type: 'button',
          className: `jld-btn jld-btn--sm${s.selectedTribeId === id ? ' jld-btn--primary' : ''}`,
        }, `${LOT_CN[i]}・${st.name}`);
        btn.addEventListener('click', () => store.selectTribe(id, st.name));
        return btn;
      });
      const replayBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '重看 21 人勘地與冊子');
      replayBtn.addEventListener('click', () => this.onReplayCh18());
      nodes.push(el('div', { className: 'jld-lot-quick-row' }, ...lotPills, replayBtn));
    }

    const quickBar = el(
      'div',
      { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;' },
      el('span', { style: 'font-size:12.5px;color:var(--jld-ink-3);font-weight:700;' }, '看看這幾個地方：'),
      this.quickSelectBtn('基色', s.selectedPlaceId === 'place-gezer', () => {
        store.selectPlace('place-gezer', '基色');
        this.focusPlaceOnMap('place-gezer');
      }),
      this.quickSelectBtn('加拿河的界線', Boolean(s.selectedSegmentId?.startsWith('seg-kanah')), () => {
        store.selectSegment('seg-kanah-03', '加拿河');
        this.mapView.focusBbox([32.02, 34.76, 32.26, 35.28], false);
      }),
      this.quickSelectBtn('西緬的城邑', s.selectedTribeId === 'allot-simeon', () => {
        store.selectTribe('allot-simeon', '西緬');
        this.mapView.focusBbox([30.9, 34.3, 31.65, 35.2], false);
      }),
      this.quickSelectBtn('底璧', s.selectedPlaceId === 'place-debir', () => {
        store.selectPlace('place-debir', '底璧');
        this.focusPlaceOnMap('place-debir');
      }),
    );
    nodes.push(quickBar);

    const handlePlaceLink: PlaceLinkHandler = (placeId, mode) => {
      if (mode === 'leave') this.mapView.clearHighlight();
      else this.mapView.highlightPlace(placeId, mode === 'tap' ? 'tap' : 'hover');
    };

    if (s.selectedSegmentId) {
      nodes.push(el('div', { className: 'jld-selected-card-slot' }, s.selectedSegmentId.startsWith('seg-kanah')
        ? renderKanahCard(s.selectedSegmentId, this.onOpenVersion, handlePlaceLink)
        : renderReferenceBoundaryCard(s.selectedSegmentId)));
    } else if (s.selectedTribeId) {
      nodes.push(el('div', { className: 'jld-selected-card-slot' }, renderTribeCard(s.selectedTribeId, this.onOpenVersion, handlePlaceLink)));
    } else if (s.selectedPlaceId) {
      nodes.push(el('div', { className: 'jld-selected-card-slot' }, renderPlaceCard(s.selectedPlaceId, 'split', s.showJudges1, this.onOpenVersion, handlePlaceLink)));
    } else {
      nodes.push(
        el('div', { className: 'jld-card' },
          el('h3', { className: 'jld-card-title' }, '點地圖上的城、界線或支派看依據'),
          el('p', { style: 'margin:0;color:var(--jld-ink-2);' },
            '點選地圖上的基色、底璧、加拿河的界線或任一支派，可查看經文出處與各家說法。',
          ),
        ),
      );
    }

    nodes.push(
      el('div', { className: 'jld-card' },
        el('h3', { style: 'margin:0;font-size:16px;' }, '分地插曲'),
        el('div', { style: 'display:flex;flex-direction:column;gap:8px;' },
          ...EPISODES.map((ep) =>
            el('details', { className: 'jld-details' },
              el('summary', null, ep.title),
              el('div', { className: 'jld-details-body' },
                CONTENT[ep.cardId] ? renderContentParagraphs(CONTENT[ep.cardId], undefined, handlePlaceLink) : null,
                el('a', { href: entryUrlForId(ep.cardId) ?? entryUrl(ep.type, ep.entry), target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, '查看完整條目（另開網頁）'),
              ),
            ),
          ),
        ),
      ),
    );

    return nodes;
  }

  private buildLivePanel(s: ReturnType<typeof store.get>): HTMLElement[] {
    const nodes: HTMLElement[] = [];

    const mkCheck = (label: string, checked: boolean, onChange: (v: boolean) => void) => {
      const inp = el('input', { type: 'checkbox', checked });
      inp.addEventListener('change', () => onChange(inp.checked));
      return el('label', { className: 'jld-check-label' }, inp, el('span', null, label));
    };

    nodes.push(
      el('div', { className: 'jld-check-row' },
        mkCheck('各支派的地', s.showTribes, (v) => store.patch({ showTribes: v })),
        mkCheck('利未人的四十八城', s.showLevite, (v) => store.patch({ showLevite: v })),
        mkCheck('六座逃城', s.showRefuge, (v) => store.patch({ showRefuge: v })),
      ),
    );

    const clanEntries = Object.entries(CLAN_META) as Array<[Clan, typeof CLAN_META[Clan]]>;
    nodes.push(
      el('div', { className: 'jld-clan-grid', role: 'group', 'aria-label': '依利未人的四組篩選' },
        ...clanEntries.map(([clan, meta]) => {
          const active = s.leviteClan === clan;
          const btn = el('button', {
            type: 'button',
            className: `jld-clan-btn${active ? ' is-active' : ''}`,
            'data-clan': clan,
            'aria-pressed': active ? 'true' : 'false',
          },
            el('span', { style: `color:${meta.color};font-size:17px;line-height:1;` }, meta.symbolChar),
            el('span', null, `${meta.label}・${meta.count} 座`),
          );
          btn.addEventListener('click', () => {
            store.patch({ leviteClan: active ? null : clan });
            store.announce(active ? '顯示全部四十八城' : `篩選：${meta.label}（${meta.count} 座）`);
          });
          return btn;
        }),
      ),
    );

    const handlePlaceLink: PlaceLinkHandler = (placeId, mode) => {
      if (mode === 'leave') this.mapView.clearHighlight();
      else this.mapView.highlightPlace(placeId, mode === 'tap' ? 'tap' : 'hover');
    };

    if (s.selectedPlaceId) {
      nodes.push(el('div', { className: 'jld-selected-card-slot' }, renderPlaceCard(s.selectedPlaceId, 'live', s.showJudges1, this.onOpenVersion, handlePlaceLink)));
    }

    const activeClan = s.leviteClan;
    const listCities = activeClan
      ? SAMPLES.leviteCities.filter((c) => c.clan === activeClan)
      : SAMPLES.leviteCities;

    const byDonors = new Map<string, typeof listCities>();
    for (const c of listCities) {
      const key = c.donors.map((d) => TRIBE_STYLES[d]?.name.replace(/（.+）/, '') ?? d).join('、');
      const arr = byDonors.get(key) ?? [];
      arr.push(c);
      byDonors.set(key, arr);
    }

    const donorRows = [...byDonors.entries()].map(([donorLabel, cities]) =>
      el('div', { style: 'padding-top:8px;border-top:1px solid var(--jld-border);display:flex;flex-direction:column;gap:6px;' },
        el('div', { style: 'font-size:13.5px;font-weight:700;color:var(--jld-ink-2);' }, `${donorLabel}給出（${cities.length} 座）`),
        el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;' },
          ...cities.map((c) => {
            const isSel = s.selectedPlaceId === c.placeId;
            const btn = el('button', {
              type: 'button',
              className: `jld-step-pill${isSel ? ' is-active' : ''}`,
            }, `${c.name}${c.refuge ? '（逃城）' : ''}`);
            btn.addEventListener('click', () => {
              store.selectPlace(c.placeId, c.name);
              this.focusPlaceOnMap(c.placeId);
            });
            return btn;
          }),
        ),
      ),
    );

    nodes.push(
      el('div', { className: 'jld-card' },
        el('h3', { style: 'margin:0;font-size:16px;' }, activeClan ? `${CLAN_META[activeClan].label}的城邑（依給城支派分列）` : '利未人的四十八城（依給城支派分列）'),
        ...donorRows,
      ),
    );

    return nodes;
  }

  private buildTakenPanel(s: ReturnType<typeof store.get>): HTMLElement[] {
    const nodes: HTMLElement[] = [];

    nodes.push(
      el('div', { className: 'jld-caution-banner' },
        el('span', { className: 'jld-kc-en' }, '「Taking possession and dividing are two things.」'),
        el('span', null, '（取得與分配是兩件事。）'),
        el('span', { className: 'jld-source-attr' }, 'KingComments・書13'),
      ),
    );

    const jdgInp = el('input', { type: 'checkbox', checked: s.showJudges1, id: 'jld-judges1-toggle' });
    jdgInp.addEventListener('change', () => {
      store.patch({ showJudges1: jdgInp.checked });
      store.announce(jdgInp.checked ? '已開啟：約書亞死後（士師記第1章）對照' : '已關閉：約書亞死後（士師記第1章）對照');
    });

    nodes.push(
      el('label', { className: 'jld-check-label is-judges', for: 'jld-judges1-toggle' },
        jdgInp,
        el('span', null, '約書亞死後（士師記第1章）'),
      ),
    );

    const handlePlaceLink: PlaceLinkHandler = (placeId, mode) => {
      if (mode === 'leave') this.mapView.clearHighlight();
      else this.mapView.highlightPlace(placeId, mode === 'tap' ? 'tap' : 'hover');
    };

    if (s.selectedPlaceId) {
      nodes.push(el('div', { className: 'jld-selected-card-slot' }, renderPlaceCard(s.selectedPlaceId, 'taken', s.showJudges1, this.onOpenVersion, handlePlaceLink)));
    }

    const visibleRecords = TAKEN_RECORDS.filter((r) => (r.book === '書' || s.showJudges1) && r.kind !== '未得之地');
    const regionalRows = TAKEN_REGIONAL_RECORDS.filter((r) => r.book === '書' || s.showJudges1);

    nodes.push(
      el('div', { className: 'jld-card' },
        el('h3', { style: 'margin:0;font-size:16px;' }, '經文記下的城邑與地區'),
        el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;' },
          ...visibleRecords.map((r) => {
            const isSel = s.selectedPlaceId === r.placeId;
            const isJudges = r.book === '士';
            const btn = el('button', {
              type: 'button',
              className: `jld-step-pill${isJudges ? ' is-judges-pill' : ''}${isSel ? ' is-active' : ''}`,
            }, `${r.name}（${r.refs[0]}）`);
            btn.addEventListener('click', () => {
              store.selectPlace(r.placeId, r.name);
              this.focusPlaceOnMap(r.placeId);
            });
            return btn;
          }),
        ),
        regionalRows.length
          ? el('div', { style: 'display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px solid var(--jld-border);font-size:13.5px;' },
              ...regionalRows.map((rr) =>
                el('div', { style: 'color:var(--jld-ink-2);' },
                  el('strong', null, `${rr.tribeId ? (TRIBE_STYLES[rr.tribeId]?.name.replace(/（.+）/, '') ?? rr.tribeId) : rr.placeName ?? rr.kind}（${rr.ref}）：`),
                  `「${formatInnerQuotes(rr.quote)}」`,
                ),
              ),
            )
          : null,
        el('details', { className: 'jld-details' },
          el('summary', null, '書21:43–45 怎麼總結這件事？'),
          el('div', { className: 'jld-details-body' },
            el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verseText('書21:43'))}」（書21:43）`),
            el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verseText('書21:44'))}」（書21:44）`),
            el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verseText('書21:45'))}」（書21:45）`),
            CONTENT['taken-summary'] ? renderContentParagraphs(CONTENT['taken-summary'], undefined, handlePlaceLink) : null,
          ),
        ),
      ),
    );

    return nodes;
  }

  private quickSelectBtn(label: string, active: boolean, onClick: () => void): HTMLButtonElement {
    const b = el('button', { type: 'button', className: `jld-step-pill${active ? ' is-active' : ''}` }, label);
    b.addEventListener('click', onClick);
    return b;
  }
}
