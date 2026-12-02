import { el } from './dom';
import {
  CITY_GROUPS,
  CLAN_META,
  CONTENT,
  EVIDENCE_BY_ID,
  PLACE_BY_ID,
  SAMPLES,
  SPEC_PLACES,
  TRIBES_BY_PLACE_ID,
  TRIBE_STYLES,
  VERSES,
  entryUrlForId,
  formatEvidenceCitation,
  getPlaceCertainty,
  getPlaceCoord,
  leviteBasisText,
} from './data';
import { formatInnerQuotes, renderContentParagraphs, replaceSourceCodes, type PlaceLinkHandler } from './contentRenderer';
import { store } from './store';

interface DirectoryRow {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  tribeLabel: string;
  refsText: string;
  certaintyLabel: string;
  searchBlob: string;
  note?: string;
}

const CERTAINTY_LABEL: Record<string, string> = {
  exact: '位置較確定',
  area: '大概在這一帶',
  multi: '可能有好幾說',
  unplaced: '還找不到',
};

const PROBLEM_DEFS: Array<{ id: string; title: string; refs: string }> = [
  { id: 'problem-judah-on-jordan', title: '「約但河那裡的猶大」是指哪裡？', refs: '書19:34' },
  { id: 'problem-shihor', title: '埃及小河與西曷河是同一條河嗎？', refs: '書13:3；書15:4、47' },
  { id: 'problem-zebulun-sea', title: '西布倫是內陸支派，為何祝福詞提到海口？', refs: '書19:10–16；創49:13' },
  { id: 'problem-taanach', title: '瑪拿西在別的支派境內有城，為什麼列在他們名下，卻又沒能趕走當地人？', refs: '書17:11–12；士1:27' },
  { id: 'problem-city-counts', title: '經文寫的城數，和名單實際列出的座數為什麼對不上？', refs: '書15:32；書19:6、30' },
  { id: 'problem-reuben-gad', title: '流便和迦得的疆界為什麼有重疊，城名也兩邊都出現？', refs: '書13:15–28；民32:34–38' },
  { id: 'problem-chronicles-levites', title: '書21 和代上6 的利未四十八城，為什麼有些名字不一樣？', refs: '書21:34–36；代上6:77–78' },
];

function lookupVerseEntries(ref: string): Array<{ ref: string; text: string }> {
  if (!ref) return [];
  if (VERSES[ref]) return [{ ref, text: VERSES[ref] }];
  const parts = ref.split(/[、，,]/).map((s) => s.trim()).filter(Boolean);
  const out: Array<{ ref: string; text: string }> = [];
  for (const part of parts) {
    if (VERSES[part]) {
      out.push({ ref: part, text: VERSES[part] });
      continue;
    }
    const m = part.match(/^([^\d:]+:\d+|\D+\d+):(\d+)[–-](\d+)$/);
    if (m) {
      const prefix = part.slice(0, part.indexOf(':'));
      const sNum = Number(m[2]);
      const eNum = Number(m[3]);
      for (let v = sNum; v <= eNum; v += 1) {
        const k = `${prefix}:${v}`;
        if (VERSES[k]) out.push({ ref: k, text: VERSES[k] });
      }
    }
  }
  return out;
}

function cleanTribeShortName(tribeId: string): string {
  const st = TRIBE_STYLES[tribeId];
  return st ? st.name.replace(/（.+）/, '') : tribeId;
}

function openPlaceFromArchive(placeId: string): void {
  store.patch({ peekPlaceId: placeId });
}

const onArchivePlaceLink: PlaceLinkHandler = (pid, mode) => {
  if (mode === 'tap' && pid) openPlaceFromArchive(pid);
};

export class Archive {
  readonly root: HTMLElement;
  private searchInput: HTMLInputElement;
  private dirCountEl: HTMLElement;
  private tbody: HTMLElement;
  private rows: DirectoryRow[];

  constructor(onOpenVersion: () => void) {
    this.rows = this.buildDirectoryRows();

    this.searchInput = el('input', {
      type: 'search',
      id: 'jld-archive-search',
      className: 'jld-search-input',
      style: 'max-width:360px;',
      placeholder: '在名冊找城名、異名、支派或經節（如：迦特臨門、書21:24）',
      'aria-label': '在名冊搜尋地名',
    });

    this.dirCountEl = el('span', { className: 'jld-badge-pill' });
    this.tbody = el('tbody');
    this.renderRows('');

    this.searchInput.addEventListener('input', () => {
      const q = this.searchInput.value.trim();
      store.patch({ archiveQuery: q });
      this.renderRows(q);
    });

    store.subscribe(() => {
      const s = store.get();
      if (this.searchInput.value.trim() !== s.archiveQuery && document.activeElement !== this.searchInput) {
        this.searchInput.value = s.archiveQuery;
        this.renderRows(s.archiveQuery);
      }
    });

    const quickNav = el(
      'nav',
      { className: 'jld-archive-nav', 'aria-label': '整理區導覽' },
      el('a', { className: 'jld-btn jld-btn--sm', href: '#archive-directory' }, `地名名冊（${this.rows.length}）`),
      el('a', { className: 'jld-btn jld-btn--sm', href: '#archive-cities' }, '各支派城邑清單'),
      el('a', { className: 'jld-btn jld-btn--sm', href: '#archive-levite' }, '利未四十八城與代上 6 對照'),
      el('a', { className: 'jld-btn jld-btn--sm', href: '#archive-problems' }, `疆界與地名難題（${PROBLEM_DEFS.length}）`),
      el('a', { className: 'jld-btn jld-btn--sm', href: '#about' }, '關於這張地圖'),
    );

    const directorySection = this.buildDirectorySection();
    const citiesSection = this.buildCitiesSection();
    const leviteSection = this.buildLeviteSection();
    const problemsSection = this.buildProblemsSection();
    const aboutSection = this.buildAboutSection(onOpenVersion);

    this.root = el(
      'section',
      { className: 'jld-archive', id: 'archive-section', 'aria-label': '整理區' },
      quickNav,
      directorySection,
      citiesSection,
      leviteSection,
      problemsSection,
      aboutSection,
    );
  }

  private buildDirectoryRows(): DirectoryRow[] {
    return SPEC_PLACES.map((p) => {
      const tribes = [...(TRIBES_BY_PLACE_ID.get(p.id) ?? [])].map(cleanTribeShortName);
      const tribeLabel = tribes.length ? tribes.join('、') : p.category || '未歸屬';
      const refList = p.allRefs?.length ? p.allRefs : p.refs ?? [];
      const refsText =
        refList.length <= 5
          ? refList.join('、')
          : `${refList.slice(0, 5).join('、')} 等 ${refList.length} 處`;
      const cert = getPlaceCertainty(p.id);
      const certaintyLabel = CERTAINTY_LABEL[cert] ?? '還找不到';
      const aliases = p.aliases ?? [];
      const searchBlob = [p.name, ...aliases, tribeLabel, p.category ?? '', ...refList, p.note ?? '']
        .join(' ')
        .toLowerCase();

      return {
        id: p.id,
        name: p.name,
        aliases,
        category: p.category ?? '',
        tribeLabel,
        refsText: refsText || '—',
        certaintyLabel,
        searchBlob,
        note: p.note,
      };
    });
  }

  private renderRows(rawQuery: string): void {
    const q = rawQuery.trim().toLowerCase();
    const matched = q ? this.rows.filter((r) => r.searchBlob.includes(q)) : this.rows;
    this.dirCountEl.textContent = q
      ? `找到 ${matched.length} 筆（共 ${this.rows.length} 筆）`
      : `共 ${this.rows.length} 筆（可捲動瀏覽或搜尋）`;

    if (matched.length === 0) {
      this.tbody.replaceChildren(
        el(
          'tr',
          null,
          el('td', { colSpan: 4, style: 'text-align:center;color:var(--jld-ink-3);padding:18px;' }, '沒有符合的地名，試試看換個關鍵字、異名或經節（如：迦特臨門、基色）。'),
        ),
      );
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const r of matched) {
      const nameBtn = el('button', { type: 'button', className: 'jld-link-btn' }, r.name);
      nameBtn.addEventListener('click', () => openPlaceFromArchive(r.id));

      const nameCell = el('td', null, nameBtn);
      if (r.aliases.length > 0) {
        nameCell.append(el('span', { style: 'font-size:12px;color:var(--jld-ink-3);margin-left:6px;' }, `（又名：${r.aliases.join('、')}）`));
      }
      const entryUrl = entryUrlForId(r.id);
      if (entryUrl) {
        nameCell.append(
          document.createTextNode(' '),
          el('a', { href: entryUrl, target: '_blank', rel: 'noopener noreferrer', style: 'font-size:12px;color:var(--jld-accent);' }, '條目 ↗'),
        );
      }

      const certCell = el('td', null, r.certaintyLabel);
      if (r.note) {
        certCell.append(el('div', { style: 'font-size:12px;color:var(--jld-ink-3);margin-top:2px;' }, r.note));
      }

      fragment.append(
        el(
          'tr',
          null,
          nameCell,
          el('td', null, r.tribeLabel),
          el('td', null, r.refsText),
          certCell,
        ),
      );
    }
    this.tbody.replaceChildren(fragment);
  }

  private buildDirectorySection(): HTMLElement {
    return el(
      'div',
      { id: 'archive-directory' },
      el(
        'div',
        { className: 'jld-archive-head' },
        el(
          'div',
          null,
          el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
            el('h2', { className: 'jld-archive-title' }, '地名名冊'),
            this.dirCountEl,
          ),
          el(
            'p',
            { className: 'jld-archive-sub' },
            '收錄約書亞記分地相關全數四百四十三筆地名與自然地理；同名但屬不同支派的城分開列（例如兩座迦特臨門）。點地名會在下方開小卡，不會把正在讀的頁面拉走。',
          ),
        ),
        this.searchInput,
      ),
      el(
        'div',
        { className: 'jld-table-wrap jld-table-wrap--scroll' },
        el(
          'table',
          { className: 'jld-table' },
          el(
            'thead',
            null,
            el('tr', null, el('th', null, '地名'), el('th', null, '所屬支派／類別'), el('th', null, '經節'), el('th', null, '位置說明')),
          ),
          this.tbody,
        ),
      ),
    );
  }

  private buildCitiesSection(): HTMLElement {
    const groupsByTribe = new Map<string, typeof CITY_GROUPS>();
    for (const g of CITY_GROUPS) {
      const list = groupsByTribe.get(g.tribeId) ?? [];
      list.push(g);
      groupsByTribe.set(g.tribeId, list);
    }

    const tribeCards: HTMLElement[] = [];
    for (const [tribeId, groups] of groupsByTribe.entries()) {
      const tribeTitle = TRIBE_STYLES[tribeId]?.name ?? tribeId;
      const bodyNodes: HTMLElement[] = [];

      for (const g of groups) {
        if (g.countOnly) {
          const headerRow = el(
            'div',
            { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;' },
            el('strong', { style: 'font-size:15px;' }, `${g.name}（${g.ref}）`),
            el('span', { className: 'jld-badge-pill' }, `經文記「${g.statedCountText ?? ''}」・這節沒有逐城列名`),
          );
          const noteEl = el(
            'div',
            { style: 'font-size:13px;color:var(--jld-ink-2);' },
            `這節經文只寫總數（${g.statedCountText ?? ''}），沒有逐城列名。`,
          );
          bodyNodes.push(
            el('div', { style: 'display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--jld-border);' }, headerRow, noteEl),
          );
          continue;
        }

        const cityItems = g.cities.filter((c) => c.kind !== 'landmark');
        const landmarkItems = g.cities.filter((c) => c.kind === 'landmark');
        const listedCitiesCount = cityItems.length;
        const landmarkCount = landmarkItems.length;
        const hasDiff = g.statedCountValue !== undefined && g.statedCountValue !== listedCitiesCount;

        const countParts: string[] = [];
        if (listedCitiesCount > 0) countParts.push(`逐名列 ${listedCitiesCount} 座城`);
        if (landmarkCount > 0) countParts.push(`沿界 ${landmarkCount} 處`);
        const countSummary = countParts.length > 0 ? countParts.join('、') : '這節沒有逐城列名';
        const countBadgeText = g.statedCountText
          ? `經文寫「${g.statedCountText}」・${countSummary}`
          : countSummary;

        const headerRow = el(
          'div',
          { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;' },
          el('strong', { style: 'font-size:15px;' }, `${g.name}（${g.ref}）`),
          el('span', { className: `jld-badge-pill${hasDiff ? ' is-uncertain' : ''}` }, countBadgeText),
        );

        const chips = el(
          'div',
          { className: 'jld-city-chip-list' },
          ...g.cities.map((c) => {
            const p = PLACE_BY_ID.get(c.placeId);
            const name = p?.name ?? c.placeId;
            const placed = Boolean(getPlaceCoord(c.placeId));
            const isLandmark = c.kind === 'landmark';
            const metaTag = [c.ref, isLandmark ? '沿界' : '', placed ? '' : '還找不到'].filter(Boolean).join('・');
            const btn = el(
              'button',
              {
                type: 'button',
                className: `jld-city-chip${placed ? '' : ' is-unlocated'}`,
                title: placed ? `${name}（${c.ref}${isLandmark ? '・沿界地名' : ''}）— 點按查看` : `${name}（${c.ref}）— 還找不到位置`,
              },
              `${name}`,
              el('span', { style: 'font-size:11.5px;color:var(--jld-ink-3);' }, metaTag),
            );
            btn.addEventListener('click', () => openPlaceFromArchive(c.placeId));
            return btn;
          }),
        );

        const groupBlock = el('div', { style: 'display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--jld-border);' }, headerRow, chips);
        if (hasDiff) {
          const listedDescParts: string[] = [];
          if (listedCitiesCount > 0) listedDescParts.push(`${listedCitiesCount} 座城`);
          if (landmarkCount > 0) listedDescParts.push(`${landmarkCount} 處沿界經過的地名`);
          groupBlock.append(
            el(
              'div',
              { style: 'font-size:13px;color:var(--jld-ink-2);' },
              `${g.countRef ?? g.ref} 寫總數為「${g.statedCountText}」${listedDescParts.length ? `，這一段逐名列出 ${listedDescParts.join('與 ')}` : '，這節沒有逐城列名'}。`,
              el('a', { href: '#problem-city-counts', style: 'margin-left:6px;color:var(--jld-accent);font-weight:700;' }, '看各家討論 →'),
            ),
          );
        }
        bodyNodes.push(groupBlock);
      }

      const tribeBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm jld-btn--ghost' }, '在地圖看支派');
      tribeBtn.addEventListener('click', () => {
        store.patch({ tab: 'split', selectedTribeId: tribeId, selectedPlaceId: null, selectedSegmentId: null });
        document.getElementById('workbench-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      tribeCards.push(
        el(
          'article',
          { className: 'jld-card' },
          el('div', { className: 'jld-card-head' }, el('h3', { className: 'jld-card-title', style: 'font-size:18px;' }, tribeTitle), tribeBtn),
          ...bodyNodes,
        ),
      );
    }

    return el(
      'div',
      { id: 'archive-cities' },
      el(
        'div',
        { className: 'jld-archive-head' },
        el(
          'div',
          null,
          el('h2', { className: 'jld-archive-title' }, '各支派城邑清單'),
          el('p', { className: 'jld-archive-sub' }, '照經文的次序列出各支派的城邑。經文寫的總數和名單實際列出的座數不同時，兩個數字都照寫，並附上說明。'),
        ),
      ),
      el('div', { className: 'jld-archive-cities' }, ...tribeCards),
    );
  }

  private buildLeviteSection(): HTMLElement {
    const introCard = CONTENT['levite-table-intro'];
    const introEl = introCard ? renderContentParagraphs(introCard, undefined, onArchivePlaceLink) : null;
    const levEntryUrl = entryUrlForId('archive-levite');
    const chronicProblemUrl = entryUrlForId('problem-chronicles-levites');

    const rows = SAMPLES.leviteCities.map((c) => {
      const donors = c.donors.map(cleanTribeShortName).join('、');
      const chrCell = el('td');
      const nonCertainItems = c.chronicles.filter((m) => m.status !== '確定');

      c.chronicles.forEach((m, i) => {
        if (i > 0) chrCell.append(el('br'));
        const basisText = leviteBasisText(m.basis);
        chrCell.append(
          el('span', { className: `jld-badge-pill${m.status === '對應不確定' ? ' is-uncertain' : ''}`, style: 'margin-right:6px;' }, m.status),
          document.createTextNode(m.name ? `${m.name}（${m.ref}）— ${basisText}` : `${m.ref} — ${basisText}`),
        );
      });

      if (nonCertainItems.length > 0) {
        const josVerses = lookupVerseEntries(c.ref);
        const chrVerses = nonCertainItems.flatMap((m) => lookupVerseEntries(m.ref));
        const expandBody = el('div', { className: 'jld-lev-expand-body' });

        for (const v of josVerses) {
          expandBody.append(el('div', null, el('strong', null, `${v.ref}：`), `「${v.text}」`));
        }
        for (const v of chrVerses) {
          expandBody.append(el('div', null, el('strong', null, `${v.ref}：`), `「${v.text}」`));
        }
        const seenEv = new Set<string>();
        for (const m of nonCertainItems) {
          expandBody.append(el('div', null, el('strong', null, '依據：'), leviteBasisText(m.basis)));
          for (const eid of m.evidenceIds ?? []) {
            if (seenEv.has(eid)) continue;
            seenEv.add(eid);
            const ev = EVIDENCE_BY_ID.get(eid);
            if (!ev || ev.source === '和合本') continue;
            expandBody.append(
              el('div', { style: 'padding-left:8px;border-left:2px solid var(--jld-border);' },
                `「${formatInnerQuotes(replaceSourceCodes(ev.quote))}」`,
                el('span', { className: 'jld-source-attr' }, formatEvidenceCitation(ev)),
              ),
            );
          }
        }

        // 針對書21:34–36 / 代上6:77–78 已有原文與註釋原句者附上難題引讀連結
        const hasProblemMatch = ['約念', '加珥他', '丁拿', '拿哈拉', '雅雜'].includes(c.name);
        if (hasProblemMatch) {
          expandBody.append(
            el(
              'div',
              null,
              '註釋怎麼說，原句在下面：',
              el('a', { href: '#problem-chronicles-levites', style: 'color:var(--jld-accent);font-weight:700;' }, '書21 和代上6 的利未城名單 ↗'),
            ),
          );
        }

        const placeEntryUrl = entryUrlForId(c.placeId) ?? entryUrlForId(c.id);
        if (placeEntryUrl) {
          expandBody.append(
            el('a', { href: placeEntryUrl, target: '_blank', rel: 'noopener noreferrer', style: 'color:var(--jld-accent);font-weight:700;' }, '看知識庫條目 ↗'),
          );
        }

        chrCell.append(
          el('details', { className: 'jld-lev-expand' }, el('summary', null, '看書21、代上6 的經文和註釋說法'), expandBody),
        );
      }

      const nameBtn = el('button', { type: 'button', className: 'jld-link-btn' }, `${c.name}${c.refuge ? '（逃城）' : ''}`);
      nameBtn.addEventListener('click', () => openPlaceFromArchive(c.placeId));

      return el(
        'tr',
        null,
        el('td', null, nameBtn),
        el('td', null, CLAN_META[c.clan].label),
        el('td', null, donors),
        el('td', null, c.ref),
        chrCell,
      );
    });

    const metaLinks = el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;' });
    if (levEntryUrl) {
      metaLinks.append(el('a', { href: levEntryUrl, target: '_blank', rel: 'noopener noreferrer', className: 'jld-btn jld-btn--sm' }, '看知識庫條目 ↗'));
    }
    if (chronicProblemUrl) {
      metaLinks.append(el('a', { href: chronicProblemUrl, target: '_blank', rel: 'noopener noreferrer', className: 'jld-btn jld-btn--sm jld-btn--ghost' }, '看《代上6》專題條目 ↗'));
    }

    return el(
      'div',
      { id: 'archive-levite' },
      el('h2', { className: 'jld-archive-title', style: 'margin-bottom:8px;' }, '利未四十八城與歷代志上第 6 章對照表'),
      el('div', { className: 'jld-card', style: 'margin-bottom:12px;' }, introEl, ...(metaLinks.childNodes.length ? [metaLinks] : [])),
      el(
        'div',
        { className: 'jld-table-wrap jld-table-wrap--scroll' },
        el(
          'table',
          { className: 'jld-table' },
          el(
            'thead',
            null,
            el('tr', null, el('th', null, '城名'), el('th', null, '宗族'), el('th', null, '給城支派'), el('th', null, '書21'), el('th', null, '代上 6 對照')),
          ),
          el('tbody', null, ...rows),
        ),
      ),
    );
  }

  private buildProblemsSection(): HTMLElement {
    const cards = PROBLEM_DEFS.map(({ id, title, refs }) => {
      const cardData = CONTENT[id];
      const bodyEl = cardData ? renderContentParagraphs(cardData, undefined, onArchivePlaceLink) : null;
      const entryUrl = entryUrlForId(id);

      const article = el(
        'article',
        { id, className: 'jld-card' },
        el(
          'div',
          { className: 'jld-card-head' },
          el('h3', { className: 'jld-card-title', style: 'font-size:18px;' }, title),
          el('span', { className: 'jld-badge-pill' }, refs),
        ),
        bodyEl,
      );
      if (entryUrl) {
        article.append(
          el(
            'div',
            { className: 'jld-card-actions' },
            el('a', { href: entryUrl, target: '_blank', rel: 'noopener noreferrer', className: 'jld-btn jld-btn--sm jld-btn--ghost' }, '看完整知識庫條目 ↗'),
          ),
        );
      }
      return article;
    });

    return el(
      'div',
      { id: 'archive-problems' },
      el(
        'div',
        { className: 'jld-archive-head' },
        el(
          'div',
          null,
          el('h2', { className: 'jld-archive-title' }, '疆界與地名難題'),
          el('p', { className: 'jld-archive-sub' }, '這裡收的是經文記載看起來有出入、或地名位置還有爭議的地方。每一題列出經文原句和各家註釋的說法，不替任何一家下結論。'),
        ),
      ),
      el('div', { className: 'jld-archive-problems' }, ...cards),
    );
  }

  private buildAboutSection(onOpenVersion: () => void): HTMLElement {
    const verBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '這張圖的版本與資料來源');
    verBtn.addEventListener('click', onOpenVersion);

    const aboutCard = CONTENT['about'];
    const sectionNodes: HTMLElement[] = [];
    if (aboutCard) {
      const paras = aboutCard.paragraphs;
      const groups: Array<{ title: string; start: number; end: number }> = [];
      let posIdx = paras.findIndex((p) => {
        const pt = p.parts[0];
        return pt && 'text' in pt && pt.text.startsWith('位置這樣決定');
      });
      let srcIdx = paras.findIndex((p) => {
        const pt = p.parts[0];
        return pt && 'text' in pt && pt.text.startsWith('出處與授權');
      });
      if (posIdx < 0) posIdx = paras.length;
      if (srcIdx < 0) srcIdx = paras.length;
      if (posIdx > 0) groups.push({ title: '這張圖怎麼畫', start: 0, end: posIdx });
      if (srcIdx > posIdx) groups.push({ title: '位置怎麼決定', start: posIdx, end: srcIdx });
      if (paras.length > srcIdx) groups.push({ title: '出處與授權', start: srcIdx, end: paras.length });

      for (const g of groups) {
        const subCard = { id: 'about', paragraphs: paras.slice(g.start, g.end) };
        sectionNodes.push(
          el('section', { style: 'display:flex;flex-direction:column;gap:8px;' },
            el('h3', { style: 'margin:4px 0 0;font-family:var(--jld-font-serif);font-size:17px;' }, g.title),
            renderContentParagraphs(subCard, undefined, onArchivePlaceLink, { cardId: 'about' }),
          ),
        );
      }
    }

    return el(
      'section',
      { id: 'archive-about', 'aria-label': '關於這張地圖' },
      el(
        'article',
        { id: 'about', className: 'jld-card' },
        el('h2', { style: 'margin:0;font-family:var(--jld-font-serif);font-size:24px;' }, '關於這張地圖'),
        ...sectionNodes,
        el('div', { className: 'jld-card-actions' }, verBtn),
      ),
    );
  }
}
