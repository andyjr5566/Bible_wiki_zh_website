import { el } from './dom';
import {
  GEOM,
  PLACE_BY_ID,
  SAMPLES,
  TRIBES_BY_PLACE_ID,
  TRIBE_STYLES,
  entryUrlForId,
  getPlaceCertainty,
  getPlaceCoord,
  getPlaceName,
  getSameSiteIds,
  verseText,
} from './data';
import { store } from './store';

const CERT_PEEK_LABEL: Record<string, string> = {
  exact: '位置較確定',
  area: '大概在這一帶',
  multi: '可能有好幾說',
  unplaced: '還找不到',
};

export class PeekReturn {
  private peekEl: HTMLElement;
  private returnBtn: HTMLButtonElement;
  private onGoToMap: (placeId: string) => void;

  constructor(onGoToMap: (placeId: string) => void) {
    this.onGoToMap = onGoToMap;
    this.peekEl = el('aside', { className: 'jld-peek', hidden: true, 'aria-label': '地點摘要小卡' });
    this.returnBtn = el('button', { type: 'button', className: 'jld-return-pill', hidden: true }, '↑ 回到剛才讀的地方');

    document.body.append(this.peekEl, this.returnBtn);

    this.returnBtn.addEventListener('click', () => {
      const y = store.get().returnScrollY;
      if (y !== null) {
        window.scrollTo({ top: y, behavior: 'auto' });
      }
      store.patch({ returnScrollY: null });
    });

    window.addEventListener(
      'scroll',
      () => {
        const y = store.get().returnScrollY;
        if (y !== null && Math.abs(window.scrollY - y) <= 200) {
          store.patch({ returnScrollY: null });
        }
        if (store.get().peekPlaceId) this.updatePlacement();
      },
      { passive: true },
    );
    window.addEventListener(
      'resize',
      () => {
        if (store.get().peekPlaceId) this.updatePlacement();
      },
      { passive: true },
    );

    store.subscribe(() => this.sync());
  }

  private updatePlacement() {
    if (this.peekEl.hidden) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw < 1024) {
      this.peekEl.classList.remove('is-right');
      return;
    }
    const candLeft = Math.max(0, vw - 456);
    const candTop = Math.max(0, vh - 320);
    const frames = [...document.querySelectorAll<HTMLElement>('.jld-map-frame')].map((n) => n.getBoundingClientRect());
    const hitsMap = frames.some(
      (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > candLeft && r.left < vw - 16 && r.bottom > candTop,
    );
    this.peekEl.classList.toggle('is-right', !hitsMap);
  }

  private sync() {
    const { peekPlaceId, returnScrollY } = store.get();
    this.returnBtn.hidden = returnScrollY === null;

    if (!peekPlaceId) {
      this.peekEl.hidden = true;
      return;
    }

    const name = getPlaceName(peekPlaceId);
    const lev = SAMPLES.leviteCities.find((c) => c.placeId === peekPlaceId || c.id === peekPlaceId);
    const specMeta = PLACE_BY_ID.get(peekPlaceId);
    const tribeNames = TRIBES_BY_PLACE_ID.get(peekPlaceId) ?? [];
    const donors = lev
      ? lev.donors.map((d) => TRIBE_STYLES[d]?.name ?? d).join('、')
      : tribeNames.length
        ? tribeNames.join('、')
        : specMeta?.category ?? '以色列境內';
    const ref = lev?.ref ?? specMeta?.allRefs?.[0] ?? specMeta?.refs?.[0] ?? '書18:1';
    const vt = verseText(ref);
    const hasCoord = Boolean(getPlaceCoord(peekPlaceId)) || Boolean(GEOM.places[peekPlaceId]?.placed);
    const certText = CERT_PEEK_LABEL[getPlaceCertainty(peekPlaceId)] ?? '還找不到';
    const wikiHref = entryUrlForId(peekPlaceId);

    const closeBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '關閉 ×');
    closeBtn.addEventListener('click', () => store.patch({ peekPlaceId: null }));

    const goBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--primary jld-btn--sm', disabled: !hasCoord }, hasCoord ? '到地圖看' : '還找不到');
    goBtn.addEventListener('click', () => {
      const savedY = window.scrollY;
      store.patch({ peekPlaceId: null, returnScrollY: savedY });
      this.onGoToMap(peekPlaceId);
    });

    const samePartners = getSameSiteIds(peekPlaceId)
      .filter((sid) => sid !== peekPlaceId)
      .map((sid) => getPlaceName(sid))
      .filter((n) => n !== name);

    const nodes: Array<HTMLElement | string> = [
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;' },
        el('strong', { style: 'font-family:var(--jld-font-serif);font-size:18px;' }, samePartners.length ? `${name}／${samePartners.join('／')}` : name),
        closeBtn,
      ),
      el('div', { style: 'font-size:13px;color:var(--jld-ink-3);' }, `${donors}・${ref}・${certText}`),
    ];
    if (vt) {
      nodes.push(el('p', { style: 'margin:0;font-family:var(--jld-font-serif);font-size:14.5px;line-height:1.7;' }, `「${vt}」`));
    }
    nodes.push(
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;' },
        wikiHref
          ? el('a', { href: wikiHref, target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn', style: 'font-size:13px;' }, '查看完整條目（另開網頁）')
          : el('span'),
        goBtn,
      ),
    );
    this.peekEl.replaceChildren(...nodes);
    this.peekEl.hidden = false;
    this.updatePlacement();
  }
}
