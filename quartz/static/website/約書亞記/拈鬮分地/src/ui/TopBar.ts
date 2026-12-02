import { el } from './dom';
import { store, type TabId } from './store';

export interface TopBarCallbacks {
  onJumpScene: (scene: number) => void;
  onJumpWorkbench: (tab?: TabId) => void;
  onJumpArchive: (anchorId: string) => void;
  onToggleCoach: () => void;
}

export class TopBar {
  readonly root: HTMLElement;
  private motionBtnTop: HTMLButtonElement;
  private motionBtnDrawer: HTMLButtonElement;
  private themeBtnTop: HTMLButtonElement;
  private themeBtnDrawer: HTMLButtonElement;
  private menuBtn: HTMLButtonElement;
  private drawerBackdrop: HTMLElement;
  private drawerEl: HTMLElement;
  private storyNavItems: Array<{ btn: HTMLButtonElement; hereEl: HTMLElement; min: number; max: number }> = [];
  private callbacks: TopBarCallbacks;

  constructor(callbacks: TopBarCallbacks) {
    this.callbacks = callbacks;

    this.menuBtn = el('button', {
      type: 'button',
      className: 'jld-btn',
      'aria-expanded': 'false',
      'aria-controls': 'jld-menu-drawer',
    }, '目錄');

    const coachBtn = el('button', {
      type: 'button',
      className: 'jld-btn jld-btn--primary',
      id: 'jld-coach-trigger',
    }, '新手教學');

    this.motionBtnTop = el('button', {
      type: 'button',
      className: 'jld-btn jld-hide-mobile',
      'aria-pressed': 'true',
    }, '動態：開');

    this.themeBtnTop = el('button', {
      type: 'button',
      className: 'jld-btn jld-hide-mobile',
      'aria-pressed': 'false',
      'aria-label': '切換深淺色外觀',
    }, '深色');

    this.root = el(
      'header',
      { className: 'jld-topbar' },
      el('div', { className: 'jld-brand' },
        el('h1', { className: 'jld-site-title' }, '拈鬮分地'),
        el('span', { className: 'jld-site-sub' }, '約書亞記 13–21 章・分地'),
      ),
      el('div', { className: 'jld-topbar-actions' },
        this.menuBtn,
        coachBtn,
        this.motionBtnTop,
        this.themeBtnTop,
      ),
    );

    this.motionBtnDrawer = el('button', {
      type: 'button',
      className: 'jld-btn jld-btn--sm',
      'aria-pressed': 'true',
    }, '開');

    this.themeBtnDrawer = el('button', {
      type: 'button',
      className: 'jld-btn jld-btn--sm',
      'aria-pressed': 'false',
    }, '淺色');

    const closeBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm', 'aria-label': '關閉目錄' }, '關閉 ×');

    const makeLink = (label: string, fn: () => void) => {
      const btn = el('button', { type: 'button', className: 'jld-drawer-link' }, label);
      btn.addEventListener('click', () => {
        this.closeDrawer();
        fn();
      });
      return btn;
    };

    const makeStorySectionLink = (label: string, scene: number, min: number, max: number) => {
      const hereEl = el('span', { className: 'jld-drawer-here', hidden: true }, '目前讀到這裡');
      const btn = el('button', { type: 'button', className: 'jld-drawer-link' }, el('span', null, label), hereEl);
      btn.addEventListener('click', () => {
        this.closeDrawer();
        this.callbacks.onJumpScene(scene);
      });
      this.storyNavItems.push({ btn, hereEl, min, max });
      return btn;
    };

    this.drawerEl = el(
      'nav',
      { className: 'jld-drawer', id: 'jld-menu-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': '網站目錄' },
      el('div', { className: 'jld-drawer-head' },
        el('h2', null, '目錄'),
        closeBtn,
      ),
      el('div', { className: 'jld-drawer-row' },
        el('span', { style: 'font-weight:700;font-size:14px;' }, '動態效果'),
        this.motionBtnDrawer,
      ),
      el('div', { className: 'jld-drawer-row' },
        el('span', { style: 'font-weight:700;font-size:14px;' }, '畫面外觀'),
        this.themeBtnDrawer,
      ),
      el('div', { className: 'jld-drawer-group' },
        el('h3', null, '開場故事（六個段落）'),
        el('div', { className: 'jld-drawer-links' },
          makeStorySectionLink('一、還有許多未得之地（書13:1–7）', 1, 1, 1),
          makeStorySectionLink('二、河東兩個半支派（書13:8–33）', 2, 2, 2),
          makeStorySectionLink('三、吉甲初分：猶大與約瑟（書14–17）', 3, 3, 5),
          makeStorySectionLink('四、示羅重測與七鬮揭曉（書18–19）', 6, 6, 18),
          makeStorySectionLink('五、逃城與利未四十八城（書20–21）', 19, 19, 20),
          makeStorySectionLink('六、結語與全地分畢（書21:43–45）', 21, 21, 21),
        ),
      ),
      el('div', { className: 'jld-drawer-group' },
        el('h3', null, '互動地圖'),
        el('div', { className: 'jld-drawer-links' },
          makeLink('土地怎麼分（疆界與城邑的依據）', () => this.callbacks.onJumpWorkbench('split')),
          makeLink('人怎麼住（利未四十八城與逃城）', () => this.callbacks.onJumpWorkbench('live')),
          makeLink('實際取得多少（未得之地與士師記第1章對照）', () => this.callbacks.onJumpWorkbench('taken')),
        ),
      ),
      el('div', { className: 'jld-drawer-group' },
        el('h3', null, '整理區'),
        el('div', { className: 'jld-drawer-links' },
          makeLink('地名名冊（443 個地名，可搜尋）', () => this.callbacks.onJumpArchive('archive-directory')),
          makeLink('各支派城邑清單（依經文次序）', () => this.callbacks.onJumpArchive('archive-cities')),
          makeLink('利未四十八城與代上 6 對照', () => this.callbacks.onJumpArchive('archive-levite')),
          makeLink('疆界與地名難題（7 題）', () => this.callbacks.onJumpArchive('archive-problems')),
          makeLink('關於這張地圖', () => this.callbacks.onJumpArchive('about')),
        ),
      ),
    );

    this.drawerBackdrop = el('div', { className: 'jld-drawer-backdrop', hidden: true }, this.drawerEl);
    document.body.append(this.drawerBackdrop);

    this.menuBtn.addEventListener('click', () => this.openDrawer());
    closeBtn.addEventListener('click', () => this.closeDrawer());
    this.drawerBackdrop.addEventListener('click', (e) => {
      if (e.target === this.drawerBackdrop) this.closeDrawer();
    });
    this.drawerEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.closeDrawer();
      } else if (e.key === 'Tab') {
        this.trapFocus(e);
      }
    });

    coachBtn.addEventListener('click', () => this.callbacks.onToggleCoach());
    const toggleMotion = () => store.setMotion(!store.get().motion);
    this.motionBtnTop.addEventListener('click', toggleMotion);
    this.motionBtnDrawer.addEventListener('click', toggleMotion);
    const toggleTheme = () => store.setTheme(store.get().theme === 'dark' ? 'light' : 'dark');
    this.themeBtnTop.addEventListener('click', toggleTheme);
    this.themeBtnDrawer.addEventListener('click', toggleTheme);

    store.subscribe(() => this.sync());
    this.sync();
  }

  private openDrawer() {
    store.patch({ menuOpen: true });
    this.drawerBackdrop.hidden = false;
    this.menuBtn.setAttribute('aria-expanded', 'true');
    this.drawerEl.querySelector<HTMLElement>('button')?.focus();
  }

  private closeDrawer() {
    store.patch({ menuOpen: false });
    this.drawerBackdrop.hidden = true;
    this.menuBtn.setAttribute('aria-expanded', 'false');
    this.menuBtn.focus();
  }

  private trapFocus(e: KeyboardEvent) {
    const focusables = [...this.drawerEl.querySelectorAll<HTMLElement>('button, a, input, [tabindex="0"]')];
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  private sync() {
    const { motion, theme, storyScene } = store.get();
    this.motionBtnTop.textContent = motion ? '動態：開' : '動態：關';
    this.motionBtnTop.setAttribute('aria-pressed', motion ? 'true' : 'false');
    this.motionBtnDrawer.textContent = motion ? '動態：開' : '動態：關';
    this.motionBtnDrawer.setAttribute('aria-pressed', motion ? 'true' : 'false');
    const isDark = theme === 'dark';
    this.themeBtnTop.textContent = isDark ? '淺色' : '深色';
    this.themeBtnTop.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    this.themeBtnDrawer.textContent = isDark ? '深色模式（點改淺色）' : '淺色模式（點改深色）';
    this.themeBtnDrawer.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    for (const item of this.storyNavItems) {
      const active = storyScene >= item.min && storyScene <= item.max;
      item.btn.classList.toggle('is-current', active);
      item.hereEl.hidden = !active;
    }
  }
}
