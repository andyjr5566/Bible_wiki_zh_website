import { el } from './dom';
import { CONTENT } from './data';
import { store } from './store';

function tutorialPart(stepIndex: number, partIndex: number, fallback: string): string {
  const part = CONTENT['tutorial']?.paragraphs?.[stepIndex]?.parts?.[partIndex];
  if (!part) return fallback;
  if ('text' in part) return part.text;
  if ('translation' in part && part.translation) return part.translation;
  if ('quote' in part && part.quote) return part.quote;
  return fallback;
}

interface CoachStep {
  chapter: number;
  stepInChapter: number;
  title: string;
  targetSelector: string;
  ask: string;
  done: () => boolean;
  say: string;
}

const CHAPTER_NAMES = [
  '第一段：找到一座城，看地圖怎麼畫',
  '第二段：用同一座城，換三個角度看',
  '第三段：對照後來，再學怎麼自己查',
];

const CHAPTER_SUMS = [
  tutorialPart(2, 2, '你已經會找城、開卡片，也能點開界線查這張圖是怎麼照經文畫的。'),
  tutorialPart(5, 2, '三個分頁看的是同一張地圖，選著一座城一路切換，就能把分給誰、誰去住、有沒有拿到串起來看。'),
  tutorialPart(8, 2, '三段都做完了。你可以從開場故事順著經文一路往下看，也可以隨時回地圖點任何一個支派、一段界線或一座城。'),
];

let visitedVersionInStep8 = false;

const STEPS: CoachStep[] = [
  {
    chapter: 0, stepInChapter: 1, title: '找基色這座城',
    targetSelector: '#jld-wb-search',
    ask: tutorialPart(0, 0, '先找一座城。在地圖上方的搜尋框打基色，再點清單裡的基色。'),
    done: () => store.get().selectedPlaceId === 'place-gezer',
    say: tutorialPart(0, 1, '找到了。地圖上的基色被紅圈圈起來，卡片在講這座城的事：上面是和合本經文，往下是白話重點與各家說法。'),
  },
  {
    chapter: 0, stepInChapter: 2, title: '打開原文和各家說法',
    targetSelector: 'details[data-layer="voices"] > summary',
    ask: tutorialPart(1, 0, '點開卡片裡的各家怎麼說。'),
    done: () => Boolean(document.querySelector<HTMLDetailsElement>('details[data-layer="voices"]')?.open),
    say: tutorialPart(1, 1, '卡片由淺到深排好。只想快速看懂，看最上面就夠了；想查證，或想看各家註釋怎麼讀，再往下點開。'),
  },
  {
    chapter: 0, stepInChapter: 3, title: '點一段界線看依據',
    targetSelector: '[data-action="open-kanah"]',
    ask: tutorialPart(2, 0, '點地圖上那段加拿河的界線，或點卡片裡的看加拿河這段界線。'),
    done: () => Boolean(store.get().selectedSegmentId?.startsWith('seg-kanah')),
    say: tutorialPart(2, 1, '每一條界線都能點開，看經文怎麼寫、為什麼畫成實線或虛線、河的走向有多確定。虛線或斷開的地方，就是經文沒有細寫，或現在還找不到的地方。'),
  },
  {
    chapter: 1, stepInChapter: 1, title: '切到人怎麼住',
    targetSelector: '#tab-btn-live',
    ask: tutorialPart(3, 0, '讓基色保持選著，點上面的分頁人怎麼住。'),
    done: () => store.get().tab === 'live' && store.get().selectedPlaceId === 'place-gezer',
    say: tutorialPart(3, 1, '切了分頁，基色還是選著，不用重找。地圖上各支派的底色淡下去，換成利未人的四十八座城浮上來。基色是其中一座，由以法蓮給出（書21:21）。'),
  },
  {
    chapter: 1, stepInChapter: 2, title: '看利未人哪一組住這裡',
    targetSelector: '[data-clan="哥轄其餘的子孫"]',
    ask: tutorialPart(4, 0, '點組別按鈕裡的哥轄其餘的子孫，十座。'),
    done: () => store.get().leviteClan === '哥轄其餘的子孫',
    say: tutorialPart(4, 1, '這十座城都亮起來了。利未人沒有分到整片領土（書13:14），是分散住在各支派給的城裡（書21:41）。卡片把各支派給了哪些城列在一起，基色在其中（書21:21）。'),
  },
  {
    chapter: 1, stepInChapter: 3, title: '切到實際取得多少',
    targetSelector: '#tab-btn-taken',
    ask: tutorialPart(5, 0, '再點上面的分頁實際取得多少。'),
    done: () => store.get().tab === 'taken' && store.get().selectedPlaceId === 'place-gezer',
    say: tutorialPart(5, 1, '還是同一座基色，換個角度看到另一件事：書16:10 說以法蓮沒有趕出住在基色的迦南人，讓他們留在以法蓮人中間做苦工。地圖上分了地，不代表當時已經完全拿下來。'),
  },
  {
    chapter: 2, stepInChapter: 1, title: '打開士師記第 1 章對照',
    targetSelector: '#jld-judges1-toggle',
    ask: tutorialPart(6, 0, '勾選卡片上方的約書亞死後（士師記第1章）。'),
    done: () => store.get().showJudges1 === true,
    say: tutorialPart(6, 1, '基色的卡片多出一欄，並列士1:29；地圖上基色旁邊也多了一個小記號。約書亞記和士師記寫的是不同時候的事，兩邊分開畫，不會混在一起。'),
  },
  {
    chapter: 2, stepInChapter: 2, title: '看這張圖的版本與來源',
    targetSelector: '#workbench-section .jld-map-version-btn',
    ask: tutorialPart(7, 0, '點地圖左上角的本站經文重建圖・第1版（2026）。'),
    done: () => store.get().versionOpen === true || visitedVersionInStep8,
    say: tutorialPart(7, 1, '古代地名和疆界有很多考證上的討論。點開這裡，可以看這張圖用了哪些資料、怎麼取捨；以後有新證據改版，也會記在這裡。'),
  },
  {
    chapter: 2, stepInChapter: 3, title: '在名冊找同名的城',
    targetSelector: '#jld-archive-search',
    ask: tutorialPart(8, 0, '按下方的捲到名冊，在名冊的搜尋框打迦特臨門。'),
    done: () => store.get().archiveQuery.includes('迦特臨門'),
    say: tutorialPart(8, 1, '約書亞記有兩座城都叫迦特臨門，一座在但（書21:24），一座在瑪拿西（書21:25），名冊把它們分開列。點名冊裡的城名，畫面下方會先開一張小卡，不會把你正在讀的頁面拉走；想看地圖時，再按到地圖看。'),
  },
];

export class Coach {
  private panel: HTMLElement;
  private highlighted: HTMLElement | null = null;
  private inChapterSummary = false;

  constructor() {
    this.panel = el('aside', { className: 'jld-coach', hidden: true, 'aria-label': '新手教學小助手' });
    document.body.append(this.panel);

    document.addEventListener('click', () => {
      if (store.get().coachOpen) queueMicrotask(() => this.sync());
    });
    document.addEventListener('scroll', () => {
      if (store.get().coachOpen) this.updatePlacementAndEdge();
    }, { capture: true, passive: true });
    window.addEventListener('resize', () => {
      if (store.get().coachOpen) this.updatePlacementAndEdge();
    }, { passive: true });
    store.subscribe(() => this.sync());
  }

  open(chapter = 0) {
    this.inChapterSummary = false;
    visitedVersionInStep8 = false;
    const stepIdx = STEPS.findIndex((st) => st.chapter === chapter);
    store.patch({
      coachOpen: true,
      coachChapter: chapter,
      coachStep: stepIdx >= 0 ? stepIdx : 0,
    });
  }

  close() {
    this.clearHighlight();
    this.panel.classList.remove('is-top', 'is-below-tabs', 'is-compact');
    this.inChapterSummary = false;
    store.patch({ coachOpen: false });
  }

  private clearHighlight() {
    if (this.highlighted) {
      this.highlighted.classList.remove('jld-coach-highlight');
      this.highlighted = null;
    }
  }

  private getTargetEl(step: CoachStep): HTMLElement | null {
    const found = document.querySelector<HTMLElement>(step.targetSelector);
    if (found && found.offsetParent !== null) return found;
    if (step.targetSelector === '#jld-wb-search') {
      return document.querySelector<HTMLElement>('.jld-search-mobile-btn') ?? found;
    }
    return found;
  }

  private updatePlacementAndEdge(withHighlight = true) {
    const s = store.get();
    if (!s.coachOpen) return;
    const step = STEPS[s.coachStep];
    if (!step) return;
    const target = withHighlight ? this.getTargetEl(step) : null;
    this.clearHighlight();

    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const isPortraitMobile = vw < 1024 && !(vh <= 460 && vw > vh);

    const rectsOverlap = (a: DOMRect, b: DOMRect, pad = 6): boolean =>
      a.width > 0 &&
      a.height > 0 &&
      b.width > 0 &&
      b.height > 0 &&
      a.left < b.right + pad &&
      a.right > b.left - pad &&
      a.top < b.bottom + pad &&
      a.bottom > b.top - pad;

    const isVisibleOnScreen = (r: DOMRect | null): r is DOMRect =>
      Boolean(r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw);

    let targetRect: DOMRect | null = null;
    if (target) {
      target.classList.add('jld-coach-highlight');
      this.highlighted = target;
      const r = target.getBoundingClientRect();
      if (isVisibleOnScreen(r)) targetRect = r;
    }

    const navObstacles = [
      ...document.querySelectorAll<HTMLElement>('.jld-archive-nav a'),
      ...document.querySelectorAll<HTMLElement>('#workbench-section .jld-tab'),
      ...document.querySelectorAll<HTMLElement>('#workbench-section .jld-stepper'),
      document.querySelector<HTMLElement>('#workbench-section .jld-tabbar'),
      document.querySelector<HTMLElement>('#jld-wb-search'),
      document.querySelector<HTMLElement>('[data-action="open-kanah"]'),
    ]
      .map((el) => (el && el.offsetParent !== null ? el.getBoundingClientRect() : null))
      .filter((r): r is DOMRect => isVisibleOnScreen(r));

    const mapFrames = [...document.querySelectorAll<HTMLElement>('.jld-map-frame')]
      .map((el) => el.getBoundingClientRect())
      .filter(isVisibleOnScreen);

    const peekEl = document.querySelector<HTMLElement>('.jld-peek:not([hidden])');
    const peekRect = peekEl ? peekEl.getBoundingClientRect() : null;

    const candidates = isPortraitMobile
      ? [
          { top: false, belowTabs: false, compact: false },
          { top: false, belowTabs: false, compact: true },
        ]
      : [
          { top: false, belowTabs: false, compact: false },
          { top: false, belowTabs: true, compact: false },
          { top: true, belowTabs: false, compact: false },
          { top: false, belowTabs: false, compact: true },
          { top: false, belowTabs: true, compact: true },
          { top: true, belowTabs: false, compact: true },
        ];

    let best = candidates[0];
    let bestScore = Infinity;

    for (const c of candidates) {
      this.panel.classList.toggle('is-top', c.top);
      this.panel.classList.toggle('is-below-tabs', c.belowTabs);
      this.panel.classList.toggle('is-compact', c.compact);
      const pr = this.panel.getBoundingClientRect();

      let score = 0;
      if (mapFrames.some((mf) => rectsOverlap(pr, mf, 0))) score += 10000;
      if (peekRect && rectsOverlap(pr, peekRect, 6)) score += 8000;
      if (targetRect && rectsOverlap(pr, targetRect, 10)) score += 1000;
      for (const obs of navObstacles) {
        if (rectsOverlap(pr, obs, 4)) score += 200;
      }
      if (c.compact) score += 10;
      if (c.belowTabs) score += 2;
      if (c.top) score += 1;

      if (score < bestScore) {
        bestScore = score;
        best = c;
        if (score === 0) break;
      }
    }

    this.panel.classList.toggle('is-top', best.top);
    this.panel.classList.toggle('is-below-tabs', best.belowTabs);
    this.panel.classList.toggle('is-compact', best.compact);
  }

  private sync() {
    const s = store.get();
    if (!s.coachOpen || s.peekPlaceId) {
      this.panel.hidden = true;
      this.clearHighlight();
      return;
    }

    const step = STEPS[s.coachStep];
    if (!step) {
      this.close();
      return;
    }

    if (s.coachStep === 7 && s.versionOpen) {
      visitedVersionInStep8 = true;
    }
    const isDone = step.done();
    const target = this.getTargetEl(step);
    const rect = target?.getBoundingClientRect();
    const offScreen = !rect || rect.bottom < 0 || rect.top > window.innerHeight;

    const closeBtn = el('button', { type: 'button', className: 'jld-coach-btn' }, '先到這裡');
    closeBtn.addEventListener('click', () => this.close());

    const switchChapBtn = el('button', {
      type: 'button',
      className: 'jld-coach-btn jld-coach-chap-switch',
      style: 'padding:4px 9px;font-size:12px;',
      title: '切換到下一段教學',
    }, `換一段（${step.chapter + 1}/3）`);
    switchChapBtn.addEventListener('click', () => this.open((step.chapter + 1) % 3));

    if (this.inChapterSummary) {
      const hasNext = step.chapter < 2;
      const nextChapBtn = hasNext
        ? el('button', { type: 'button', className: 'jld-coach-btn jld-coach-btn--primary' }, '繼續下一段')
        : null;
      nextChapBtn?.addEventListener('click', () => this.open(step.chapter + 1));

      this.panel.replaceChildren(
        el('div', { className: 'jld-coach-head' },
          el('span', null, `新手教學・${CHAPTER_NAMES[step.chapter]}`),
          el('span', null, '小結'),
        ),
        el('div', { className: 'jld-coach-body' }, CHAPTER_SUMS[step.chapter]),
        el('div', { className: 'jld-coach-actions' },
          switchChapBtn,
          el('div', { style: 'display:flex;gap:8px;' }, closeBtn, nextChapBtn),
        ),
      );
      this.panel.hidden = false;
      this.updatePlacementAndEdge(false);
      return;
    }

    let scrollSelfBtn: HTMLElement | null = null;
    if (!isDone && offScreen && target) {
      const jumpLabel = step.targetSelector === '#jld-archive-search' ? '↓ 捲到名冊' : '↓ 捲到要點的地方';
      scrollSelfBtn = el('button', { type: 'button', className: 'jld-coach-btn', style: 'align-self:flex-start;' }, jumpLabel);
      scrollSelfBtn.addEventListener('click', () => {
        const y = window.scrollY + target.getBoundingClientRect().top - 120;
        window.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
        if (target instanceof HTMLElement && typeof target.focus === 'function') {
          target.focus({ preventScroll: true });
        }
      });
    } else if (!isDone && !target) {
      scrollSelfBtn = el('button', { type: 'button', className: 'jld-coach-btn', style: 'align-self:flex-start;' }, '↓ 捲到地圖');
      scrollSelfBtn.addEventListener('click', () => {
        const wb = document.getElementById('workbench-section');
        if (wb) window.scrollTo({ top: window.scrollY + wb.getBoundingClientRect().top - 60, behavior: 'auto' });
      });
    }

    const nextBtn = isDone
      ? el('button', { type: 'button', className: 'jld-coach-btn jld-coach-btn--primary' },
          step.stepInChapter === 3 ? '看本段小結' : '下一步')
      : null;

    nextBtn?.addEventListener('click', () => {
      if (step.stepInChapter === 3) {
        this.inChapterSummary = true;
        this.sync();
      } else {
        store.patch({ coachStep: s.coachStep + 1 });
      }
    });

    const parts: HTMLElement[] = [
      el('div', { className: 'jld-coach-head' },
        el('span', null, `新手教學・${CHAPTER_NAMES[step.chapter]}`),
        el('span', null, `${step.stepInChapter}/3`),
      ),
    ];
    if (scrollSelfBtn) parts.push(scrollSelfBtn);
    parts.push(
      el('div', { className: 'jld-coach-body' },
        isDone
          ? el('div', null, el('span', { className: 'jld-coach-done' }, '✓ 做到了：'), step.say)
          : el('div', null, el('strong', null, `${step.title}：`), step.ask),
      ),
      el('div', { className: 'jld-coach-actions' },
        switchChapBtn,
        el('div', { style: 'display:flex;gap:8px;' }, closeBtn, nextBtn),
      ),
    );
    this.panel.replaceChildren(...parts);
    this.panel.hidden = false;
    this.updatePlacementAndEdge();
  }
}
