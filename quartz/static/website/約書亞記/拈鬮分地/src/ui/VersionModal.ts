import { el } from './dom';
import { GEOM } from './data';
import { store } from './store';

const MODAL_SOURCES: Array<{ name: string; attribution: string; note: string }> = [
  { name: '和合本聖經', attribution: '經文底本', note: '各章節經文引用與分地敘述' },
  { name: '本庫所收各家註釋', attribution: '黃迦勒、拾穗、KingComments、BibleHub', note: '按各段原檔保留出處與翻譯對照' },
  { name: 'STEP Bible / STEPBible-Data', attribution: 'CC BY 4.0', note: '希伯來原文地名與經節對應證據' },
  { name: 'OpenBible.info《Bible Geocoding Data》', attribution: 'CC BY 4.0', note: '古代地名候選與經緯度參考點' },
  { name: 'Mapzen Terrain Tiles（AWS Open Data）', attribution: 'SRTM／USGS・公有領域', note: '高程陰影底圖與河谷地形判讀' },
  { name: 'Natural Earth 1:10m', attribution: '公有領域', note: '海岸線、湖泊與主要河流輪廓' },
  { name: 'ESA WorldCover 10 m 2021', attribution: 'CC BY 4.0', note: '現代地表覆蓋對照' },
  { name: 'NASA Earth Observatory / USGS Landsat 1', attribution: '公有領域（1972-09-15）', note: '死海歷史岸線對照' },
  { name: '信望愛聖經地圖（FHL）', attribution: '外連對照圖資', note: '〈書圖七〉、〈書圖九〉等傳統分界參考' },
];

export class VersionModal {
  private backdrop: HTMLElement;
  private modal: HTMLElement;
  private opener: HTMLElement | null = null;

  constructor() {
    const closeBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '關閉 ×');

    const sourceList = el(
      'ul',
      { style: 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:14px;color:var(--jld-ink-2);' },
      ...MODAL_SOURCES.map((s) =>
        el('li', null,
          el('strong', null, s.name),
          `（${s.attribution}）— ${s.note}`,
        ),
      ),
    );
    void GEOM;

    this.modal = el(
      'div',
      { className: 'jld-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'jld-ver-title' },
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:12px;' },
        el('h2', { id: 'jld-ver-title', style: 'margin:0;font-family:var(--jld-font-serif);font-size:20px;' }, '本站經文重建圖・第1版（2026）'),
        closeBtn,
      ),
      el('p', { style: 'margin:0;font-size:14.5px;color:var(--jld-ink-2);line-height:1.75;' },
        '這張地圖照約書亞記第 13–21 章的經文畫。經文說沿著河谷、山嶺的界線，畫成實線；只寫從哪裡到哪裡的，畫成虛線；中間找不到的地方就斷開，不硬接成封閉的國界。只列城名的支派，畫出城的分布。',
      ),
      el('h3', { style: 'margin:6px 0 0;font-size:15px;' }, '資料來源'),
      sourceList,
    );

    this.backdrop = el('div', { className: 'jld-modal-backdrop', hidden: true }, this.modal);
    document.body.append(this.backdrop);

    closeBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    this.modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'Tab') {
        const focusables = [...this.modal.querySelectorAll<HTMLElement>('button, a, [tabindex="0"]')];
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
    });

    store.subscribe(() => {
      this.backdrop.hidden = !store.get().versionOpen;
    });
  }

  open(opener?: HTMLElement | null) {
    this.opener = opener ?? (document.activeElement as HTMLElement | null);
    store.patch({ versionOpen: true });
    this.backdrop.hidden = false;
    this.modal.querySelector<HTMLElement>('button')?.focus();
  }

  close() {
    store.patch({ versionOpen: false });
    this.backdrop.hidden = true;
    this.opener?.focus();
    this.opener = null;
  }
}
