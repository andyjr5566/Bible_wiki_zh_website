import { el } from './dom';
import {
  CITY_GROUPS,
  CLAN_META,
  CONTENT,
  EVIDENCE_BY_ID,
  GEOM,
  MODERN_NATURAL_NAMES,
  NATURAL_BY_PLACE_ID,
  PLACE_BY_ID,
  SAMPLES,
  TAKEN_RECORDS,
  TRIBE_STYLES,
  entryUrl,
  entryUrlForId,
  formatEvidenceCitation,
  formatSameSiteQuoteAttr,
  getPlaceCertainty,
  getPlaceCoord,
  getPlaceName,
  getSameSiteIds,
  getTribeCityGroups,
  leviteBasisText,
  verseText,
} from './data';
import { formatInnerQuotes, renderContentParagraphs, replaceSourceCodes, type PlaceLinkHandler } from './contentRenderer';
import { store, type TabId } from './store';

const DRAWING_DISPLAY: Record<string, string> = {
  依地物: '順著河谷畫',
  沿谷線: '順著河谷畫',
  側向標示: '順著河谷畫',
  推估走向: '只知道從哪裡到哪裡，畫成虛線',
  短虛線: '只知道從哪裡到哪裡，畫成虛線',
  淡點線: '只知道從哪裡到哪裡，畫成虛線',
  斷開: '中間的地方還找不到，這裡斷開',
  城邑群: '經文只列城名，畫出城的分布',
  河谷的兩種走法: '這一段河谷有兩種可能的走法，先畫成虛線',
  谷線兩種走法: '這一段河谷有兩種可能的走法，先畫成虛線',
  改畫虛線: '這一段河谷有兩種可能的走法，先畫成虛線',
};

const CONFIDENCE_DISPLAY: Record<string, string> = {
  高: '位置大致清楚',
  中: '大概在這一帶',
  低: '還有不同說法',
  未定: '還找不到',
};

function cardHeader(title: string, ownerText: string, selected = true): HTMLElement {
  return el(
    'div',
    { className: 'jld-card-head' },
    el('div', { className: 'jld-card-title-group' },
      el('h3', { className: 'jld-card-title' }, title),
      selected ? el('span', { className: 'jld-selected-tag' }, '目前選取') : null,
    ),
    el('span', { className: 'jld-card-owner' }, ownerText),
  );
}

function crossTabLink(prefix: string | null, tabName: string, suffix: string, targetTab: TabId): HTMLElement {
  const btn = el('button', { type: 'button', className: 'jld-link-btn' }, `${prefix ?? ''}${tabName}${suffix}`);
  btn.addEventListener('click', () => store.setTab(targetTab));
  return btn;
}

function buildSameSiteBox(placeId: string): HTMLElement | null {
  const sameIds = getSameSiteIds(placeId);
  if (sameIds.length <= 1) return null;

  const gpMain = GEOM.places[placeId];
  const partnerEntries = sameIds
    .filter((sid) => sid !== placeId)
    .map((sid) => {
      const pname = getPlaceName(sid);
      const spec = PLACE_BY_ID.get(sid);
      const pgp = GEOM.places[sid];
      const refs = spec?.allRefs?.length ? spec.allRefs : pgp?.refs ?? [];
      const firstRef = refs[0] ?? '';
      const vt = firstRef ? verseText(firstRef) : '';
      const switchBtn = el('button', { type: 'button', className: 'jld-step-pill' }, pname);
      switchBtn.addEventListener('click', () => store.selectPlace(sid, pname));
      return { sid, pname, refs, firstRef, vt, switchBtn };
    });

  const evidenceQuotes = (gpMain?.sameSiteEvidence ?? []).map((ev) =>
    el('div', { style: 'font-size:13px;color:var(--jld-ink-2);line-height:1.65;padding-left:8px;border-left:2px solid var(--jld-border);' },
      `「${formatInnerQuotes(replaceSourceCodes(ev.quote))}」`,
      el('span', { className: 'jld-source-attr' }, formatSameSiteQuoteAttr(ev)),
    ),
  );

  return el(
    'div',
    { className: 'jld-card', 'data-same-site': placeId, style: 'background:var(--jld-surface-2);padding:10px 12px;gap:8px;' },
    el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
      el('span', { className: 'jld-badge-pill' }, '同址合標'),
      el('strong', { style: 'font-size:14px;' }, `${sameIds.map((id) => getPlaceName(id)).join('・')}`),
    ),
    ...partnerEntries.map((pe) =>
      el('div', { style: 'display:flex;flex-direction:column;gap:4px;' },
        el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
          pe.switchBtn,
          pe.refs.length ? el('span', { style: 'font-size:12.5px;color:var(--jld-ink-3);' }, pe.refs.join('、')) : null,
        ),
        pe.vt ? el('div', { style: 'font-size:13.5px;color:var(--jld-ink-2);font-family:var(--jld-font-serif);' }, `「${formatInnerQuotes(pe.vt)}」（${pe.firstRef}）`) : null,
      ),
    ),
    ...evidenceQuotes,
  );
}

export function renderPlaceCard(
  placeId: string,
  tab: TabId,
  showJudges1: boolean,
  onOpenVersion: () => void,
  onPlaceLink?: PlaceLinkHandler,
): HTMLElement {
  const leviteGrant = SAMPLES.leviteCities.find((c) => c.placeId === placeId);
  const placeName = getPlaceName(placeId);

  // 0. 自然地形地標卡（河、谷、海、湖、山）
  const nat = NATURAL_BY_PLACE_ID.get(placeId);
  const specMeta = PLACE_BY_ID.get(placeId);
  const resolvedEntryUrl = entryUrlForId(placeId) ?? (specMeta?.entry ? entryUrl(specMeta.entry.type, specMeta.entry.name, placeId) : null);
  if (nat) {
    const modern = MODERN_NATURAL_NAMES[nat.id] ?? nat.aliases ?? [];
    const primaryRef = nat.refs[0] ?? '';
    const primaryVerse = primaryRef ? verseText(primaryRef) : '';
    const natContent = CONTENT[placeId] ?? CONTENT[`place-${nat.id}`];
    const verBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '這張圖是怎麼畫的');
    verBtn.addEventListener('click', onOpenVersion);

    return el(
      'article',
      { className: 'jld-card', 'data-place-card': placeId },
      cardHeader(nat.name, `${nat.kind === 'sea' || nat.kind === 'lake' ? '水域' : nat.kind === 'mountain' ? '山脈／高地' : nat.kind === 'valley' ? '山谷' : '河流'}・${nat.refs.slice(0, 4).join('、')}${nat.refs.length > 4 ? '等' : ''}`),
      natContent ? renderContentParagraphs(natContent, undefined, onPlaceLink) : null,
      primaryVerse ? el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(primaryVerse)}」（${primaryRef}）`) : null,
      el('dl', { className: 'jld-dl' },
        modern.length ? el('dt', null, '今名／別稱') : null,
        modern.length ? el('dd', null, modern.join('、')) : null,
        el('dt', null, '經文出處'), el('dd', null, nat.refs.join('、') || '地形輔助標示'),
      ),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;' },
        verBtn,
        resolvedEntryUrl ? el('a', { href: resolvedEntryUrl, target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, '查看完整條目（另開網頁）') : null,
      ),
    );
  }

  // 1. 人怎麼住
  if (tab === 'live' && leviteGrant) {
    const donorNames = leviteGrant.donors.map((d) => TRIBE_STYLES[d]?.name.replace(/（.+）/, '') ?? d).join('、');
    const clanMeta = CLAN_META[leviteGrant.clan];
    const grantContent = placeId === 'place-gezer' ? CONTENT['grant-gezer'] : undefined;

    const dl = el(
      'dl',
      { className: 'jld-dl' },
      el('dt', null, '給城支派'), el('dd', null, donorNames),
      el('dt', null, '受城宗族'), el('dd', null, el('span', { style: `color:${clanMeta.color};font-weight:700;margin-right:4px;` }, clanMeta.symbolChar), clanMeta.label),
      el('dt', null, '附屬郊野'), el('dd', null, leviteGrant.pasture ? '連同屬城的郊野（書21:42）' : '無'),
      el('dt', null, '是否為逃城'), el('dd', null, leviteGrant.refuge ? '是（書20:7–8）' : '否'),
    );

    let hebronBox: HTMLElement | null = null;
    if (placeId === 'place-hebron') {
      hebronBox = el(
        'div',
        { className: 'jld-card', style: 'background:var(--jld-surface-2);padding:10px 12px;' },
        el('strong', { style: 'font-size:13.5px;' }, '希伯崙：三種歸屬（書21:11–13）'),
        el('ul', { style: 'margin:4px 0 0;padding-left:18px;font-size:13.5px;' },
          ...SAMPLES.hebron.map((h) => el('li', null, `${h.role}：${h.recipient ?? '誤殺人者避難處'}（${h.ref}）`)),
        ),
      );
    }

    const chrRows = leviteGrant.chronicles.map((m) => {
      const statusBadge = el(
        'span',
        { className: `jld-badge-pill${m.status === '對應不確定' ? ' is-uncertain' : ''}` },
        m.status,
      );
      const quoteEls = (m.evidenceIds ?? [])
        .map((eid) => EVIDENCE_BY_ID.get(eid))
        .filter((ev): ev is NonNullable<typeof ev> => Boolean(ev && ev.source !== '和合本'))
        .map((ev) =>
          el('div', { style: 'font-size:13px;color:var(--jld-ink-2);line-height:1.65;padding-left:8px;border-left:2px solid var(--jld-border);' },
            `「${formatInnerQuotes(replaceSourceCodes(ev.quote))}」`,
            el('span', { className: 'jld-source-attr' }, formatEvidenceCitation(ev)),
          ),
        );
      return el(
        'div',
        { style: 'padding:8px 10px;border:1px solid var(--jld-border);border-radius:6px;display:flex;flex-direction:column;gap:4px;' },
        el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
          statusBadge,
          el('strong', null, m.name ? `${m.name}（${m.ref}）` : `${m.ref} 未列名`),
        ),
        el('div', { style: 'font-size:13.5px;color:var(--jld-ink-2);' }, leviteBasisText(m.basis)),
        ...quoteEls,
      );
    });

    const voices = el(
      'details',
      { className: 'jld-details', 'data-layer': 'voices' },
      el('summary', null, '各家怎麼說與代上 6 對照'),
      el('div', { className: 'jld-details-body' },
        grantContent ? renderContentParagraphs(grantContent, undefined, onPlaceLink, { cardId: placeId }) : null,
        el('div', { style: 'display:flex;flex-direction:column;gap:6px;' },
          el('strong', { style: 'font-size:13.5px;' }, '歷代志上第 6 章怎麼寫'),
          ...chrRows,
        ),
      ),
    );

    const verse = verseText(leviteGrant.ref);
    const crossLinks = el(
      'div',
      { style: 'font-size:13.5px;color:var(--jld-ink-2);display:flex;flex-wrap:wrap;gap:12px;' },
      placeId === 'place-gezer' ? crossTabLink('到', '實際取得多少', '看', 'taken') : null,
      crossTabLink('回到', '土地怎麼分', '看', 'split'),
    );

    const sameSiteBox = buildSameSiteBox(placeId);

    return el(
      'article',
      { className: 'jld-card', 'data-place-card': placeId },
      cardHeader(placeName, `${donorNames}給出・${clanMeta.label}`),
      grantContent ? renderContentParagraphs(grantContent, undefined, onPlaceLink, { cardId: placeId }) : null,
      verse ? el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verse)}」（${leviteGrant.ref}）`) : null,
      dl,
      sameSiteBox,
      hebronBox,
      voices,
      crossLinks,
    );
  }

  // 2. 實際取得多少
  if (tab === 'taken') {
    const josRecords = TAKEN_RECORDS.filter((r) => r.placeId === placeId && r.book === '書');
    const jdgRecords = TAKEN_RECORDS.filter((r) => r.placeId === placeId && r.book === '士');
    const cardContent = CONTENT[placeId];

    const josActionSummary = josRecords.flatMap((r) =>
      r.actions.map((a) =>
        el('span', { className: 'jld-badge-pill' }, `${a.tribeLabel ? `${a.tribeLabel}・` : ''}${a.actionLabel}（${a.refs.join('、')}）`),
      ),
    );

    const verseBlocks: HTMLElement[] = [];
    const seenRefs = new Set<string>();
    for (const r of josRecords) {
      for (const ref of r.refs) {
        if (seenRefs.has(ref)) continue;
        seenRefs.add(ref);
        const vt = verseText(ref);
        if (vt) verseBlocks.push(el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(vt)}」（${ref}）`));
      }
    }

    const judgesBox = showJudges1 && jdgRecords.length
      ? el(
          'div',
          { className: 'jld-judges-box', 'data-judges-block': placeId },
          el('div', { className: 'jld-judges-title' }, `約書亞死後・${jdgRecords.flatMap((r) => r.refs).join('、')}`),
          el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin:4px 0;' },
            ...jdgRecords.flatMap((r) =>
              r.actions.map((a) =>
                el('span', { className: 'jld-badge-pill is-uncertain' }, `${a.tribeLabel ? `${a.tribeLabel}・` : ''}${a.actionLabel}（${a.refs.join('、')}）`),
              ),
            ),
          ),
          ...jdgRecords.flatMap((r) =>
            r.refs.map((ref) => {
              const vt = verseText(ref);
              return vt
                ? el('p', { style: 'margin:4px 0 0;font-family:var(--jld-font-serif);font-size:15.5px;' }, `「${formatInnerQuotes(vt)}」（${ref}）`)
                : null;
            }),
          ),
        )
      : null;

    const voices = cardContent
      ? el(
          'details',
          { className: 'jld-details', 'data-layer': 'voices', open: verseBlocks.length === 0 },
          el('summary', null, '經文怎麼寫與各家註釋'),
          el('div', { className: 'jld-details-body' }, renderContentParagraphs(cardContent, undefined, onPlaceLink, { cardId: placeId })),
        )
      : null;

    const sameSiteBox = buildSameSiteBox(placeId);
    const sameIds = getSameSiteIds(placeId);
    const refVersesExtra: HTMLElement[] = [];
    if (verseBlocks.length === 0 && !judgesBox && specMeta?.allRefs?.length) {
      for (const ref of specMeta.allRefs.slice(0, 3)) {
        const vt = verseText(ref);
        if (vt) refVersesExtra.push(el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(vt)}」（${ref}）`));
      }
    }

    const ownerText = [...new Set([...josRecords, ...jdgRecords].flatMap((r) => r.actions.map((a) => a.tribeLabel).filter(Boolean)))].join('、')
      || josRecords[0]?.actionLabel
      || specMeta?.allRefs?.slice(0, 3).join('、')
      || '';

    return el(
      'article',
      { className: 'jld-card', 'data-place-card': placeId },
      cardHeader(sameIds.length > 1 ? sameIds.map((id) => getPlaceName(id)).join('・') : placeName, ownerText),
      josActionSummary.length
        ? el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;' }, ...josActionSummary)
        : null,
      ...verseBlocks,
      ...refVersesExtra,
      judgesBox,
      sameSiteBox,
      voices,
      el('div', { style: 'font-size:13.5px;color:var(--jld-ink-2);display:flex;flex-wrap:wrap;gap:12px;' },
        leviteGrant ? crossTabLink('到', '人怎麼住', '看', 'live') : null,
        crossTabLink('到', '土地怎麼分', '看', 'split'),
        resolvedEntryUrl ? el('a', { href: resolvedEntryUrl, target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, '查看完整條目（另開網頁）') : null,
      ),
    );
  }

  // 3. 土地怎麼分 — 底璧
  if (placeId === 'place-debir') {
    const gpDebir = GEOM.places['place-debir'];
    const altToggle = el('label', { className: 'jld-check-label' },
      el('input', { type: 'checkbox', checked: store.get().showAltSites }),
      el('span', null, '在地圖上淡淡標出另一說的位置'),
    );
    altToggle.querySelector('input')?.addEventListener('change', (e) => {
      store.patch({ showAltSites: (e.target as HTMLInputElement).checked });
    });

    const candRows = [
      el('li', null, el('strong', null, '拉布德廢墟（Khirbet Rabud）'), '（地圖採用）'),
      ...(gpDebir?.alternatives ?? []).map((c) =>
        el('li', null, el('strong', null, c.label ?? c.id), '（另一說）'),
      ),
    ];

    return el(
      'article',
      { className: 'jld-card', 'data-place-card': placeId },
      cardHeader('底璧', '猶大山地・書15:15、21:15'),
      renderContentParagraphs(CONTENT['place-debir'], undefined, onPlaceLink, { cardId: placeId }),
      el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verseText('書15:15'))}」（書15:15）`),
      el('dl', { className: 'jld-dl' },
        el('dt', null, '採用位置'), el('dd', null, '拉布德廢墟（Khirbet Rabud）'),
        el('dt', null, '有多確定'), el('dd', null, CONFIDENCE_DISPLAY[gpDebir?.confidence ?? '中'] ?? (gpDebir?.confidence ?? '大概在這一帶')),
      ),
      altToggle,
      el('details', { className: 'jld-details', 'data-layer': 'evidence' },
        el('summary', null, '位置依據與補充說明'),
        el('div', { className: 'jld-details-body' },
          gpDebir?.reason ? el('p', { style: 'margin:0;font-size:13.5px;color:var(--jld-ink-2);' }, gpDebir.reason) : null,
          el('ul', { style: 'margin:0;padding-left:18px;' }, ...candRows),
          el('p', { style: 'margin:0;font-size:13px;color:var(--jld-ink-3);' },
            '出處：OpenBible.info（CC BY 4.0）、華爾頓《約書亞記背景注釋》、約書亞記研經資料（蔡哲民等）。',
          ),
          el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;' },
            el('a', { href: entryUrlForId('place-debir') ?? entryUrl('地點', '底璧（城）'), target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, '查看完整條目（另開網頁）'),
            el('a', { href: 'https://www.openbible.info/geo/ancient/ad2048e/debir-1', target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, 'OpenBible 地名資料（另開網頁）'),
          ),
        ),
      ),
    );
  }

  // 基色、西曷河或一般城卡（含 5.2「各家怎麼說」摺疊，讓新手教學第 2 步直接可開）
  const isShihor = placeId === 'place-shihor';
  const content = isShihor ? CONTENT['problem-shihor'] : CONTENT[placeId];
  const primaryRef = placeId === 'place-gezer' ? '書16:10' : leviteGrant?.ref ?? specMeta?.refs[0] ?? '';
  const primaryVerse = primaryRef ? verseText(primaryRef) : '';
  const gp = GEOM.places[placeId];
  const certainty = getPlaceCertainty(placeId);
  const certaintyText = certainty === 'exact' ? '位置較確定' : certainty === 'area' ? '大概在這一帶' : certainty === 'multi' ? '可能有好幾說' : '還找不到';
  const kanahBtn = placeId === 'place-gezer'
    ? el('button', { type: 'button', className: 'jld-btn jld-btn--sm', 'data-action': 'open-kanah' }, '看加拿河這段界線')
    : null;
  kanahBtn?.addEventListener('click', () => store.selectSegment('seg-kanah-03', '加拿河'));

  const verBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '這張圖是怎麼畫的');
  verBtn.addEventListener('click', onOpenVersion);

  const ownerSubtitle = placeId === 'place-gezer'
    ? '以法蓮・利未城'
    : leviteGrant
      ? `${leviteGrant.clan}`
      : specMeta?.refs.slice(0, 3).join('、') ?? '';

  const summaryParas = content?.paragraphs.filter((para) =>
    !para.parts.some((pt) => 'source' in pt && (pt.source === 'CT' || pt.source === 'GT' || pt.source === 'KC' || pt.source === 'BH')),
  ) ?? [];
  const voiceParas = content?.paragraphs.filter((para) =>
    para.parts.some((pt) => 'source' in pt && (pt.source === 'CT' || pt.source === 'GT' || pt.source === 'KC' || pt.source === 'BH')),
  ) ?? [];

  const topCardContent = summaryParas.length ? { id: isShihor ? 'problem-shihor' : placeId, paragraphs: summaryParas } : undefined;
  const voicesCardContent = voiceParas.length ? { id: isShihor ? 'problem-shihor' : placeId, paragraphs: voiceParas } : undefined;
  const hasAlts = (gp?.alternatives?.length ?? 0) > 0;
  const altToggle = hasAlts
    ? el('label', { className: 'jld-check-label' },
        el('input', { type: 'checkbox', checked: store.get().showAltSites }),
        el('span', null, '在地圖上淡淡標出另一說的位置'),
      )
    : null;
  altToggle?.querySelector('input')?.addEventListener('change', (e) => {
    store.patch({ showAltSites: (e.target as HTMLInputElement).checked });
  });
  const altListEl = hasAlts
    ? el('ul', { style: 'margin:0;padding-left:18px;font-size:13.5px;' },
        ...gp!.alternatives!.map((a) => el('li', null, `另一說：${a.label ?? a.id}`)),
      )
    : null;

  const sameSiteBox = buildSameSiteBox(placeId);

  return el(
    'article',
    { className: 'jld-card', 'data-place-card': placeId },
    cardHeader(placeName, ownerSubtitle),
    topCardContent ? renderContentParagraphs(topCardContent, undefined, onPlaceLink, { cardId: isShihor ? 'problem-shihor' : placeId }) : null,
    primaryVerse ? el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(primaryVerse)}」（${primaryRef}）`) : null,
    gp || specMeta ? el('dl', { className: 'jld-dl' },
      el('dt', null, '位置把握度'),
      el('dd', null, certaintyText),
      specMeta?.allRefs.length ? el('dt', null, '出現經節') : null,
      specMeta?.allRefs.length ? el('dd', null, specMeta.allRefs.join('、')) : null,
    ) : null,
    sameSiteBox,
    altToggle,
    voicesCardContent
      ? el('details', { className: 'jld-details', 'data-layer': 'voices' },
          el('summary', null, '各家怎麼說'),
          el('div', { className: 'jld-details-body' }, renderContentParagraphs(voicesCardContent, undefined, onPlaceLink, { cardId: isShihor ? 'problem-shihor' : placeId })),
        )
      : null,
    el('details', { className: 'jld-details', 'data-layer': 'evidence' },
      el('summary', null, '位置依據與補充說明'),
      el('div', { className: 'jld-details-body' },
        gp?.reason ? el('p', { style: 'margin:0;font-size:13.5px;color:var(--jld-ink-2);' }, gp.reason) : null,
        altListEl,
        el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;' },
          verBtn,
          resolvedEntryUrl
            ? el('a', { href: resolvedEntryUrl, target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, '查看完整條目（另開網頁）')
            : null,
        ),
      ),
    ),
    el('div', { style: 'font-size:13.5px;color:var(--jld-ink-2);display:flex;flex-wrap:wrap;gap:10px;align-items:center;' },
      kanahBtn,
      leviteGrant ? crossTabLink('到', '人怎麼住', '看利未城', 'live') : null,
      placeId === 'place-gezer' || TAKEN_RECORDS.some((r) => r.placeId === placeId) ? crossTabLink('到', '實際取得多少', '看', 'taken') : null,
    ),
  );
}

const SEG_ORD = ['第一段', '第二段', '第三段', '第四段'];
const KANAH_SEG_SPECS: Array<{
  id: string;
  from: string | null;
  to: string | null;
  drawing: string;
  confidence: string;
}> = [
  { id: 'seg-kanah-01', from: 'place-tappuah-ephraim', to: 'place-kanah', drawing: '斷開', confidence: '未定' },
  { id: 'seg-kanah-02', from: null, to: 'place-kanah', drawing: '側向標示', confidence: '中' },
  { id: 'seg-kanah-03', from: null, to: null, drawing: '河谷的兩種走法', confidence: '中' },
  { id: 'seg-kanah-04', from: 'place-kanah', to: 'place-sea-west', drawing: '斷開', confidence: '中' },
];

export function renderReferenceBoundaryCard(segmentId: string): HTMLElement {
  const reuben = segmentId === 'seg-reuben-jordan';
  const ref = reuben ? '書13:23' : '書19:29';
  return el('article', { className: 'jld-card', 'data-segment-card': segmentId },
    cardHeader(reuben ? '流便地業的西緣' : '亞設的海岸', ref),
    el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verseText(ref))}」（${ref}）`),
    el('dl', { className: 'jld-dl' },
      el('dt', null, '怎麼畫'), el('dd', null, reuben ? '依鹽海東岸重建' : '靠近何薩、亞革悉一帶通到海；沿海走向用虛線示意'),
      el('dt', null, '有多確定'), el('dd', null, reuben ? '與迦得的交接點待考' : '沿海走向是推估'),
    ));
}

export function renderKanahCard(
  segmentId: string,
  onOpenVersion: () => void,
  onPlaceLink?: PlaceLinkHandler,
): HTMLElement {
  const seg = KANAH_SEG_SPECS.find((s) => s.id === segmentId) ?? KANAH_SEG_SPECS[2];

  const segTabs = KANAH_SEG_SPECS.map((s, idx) => {
    const btn = el(
      'button',
      { type: 'button', className: `jld-step-pill${s.id === seg.id ? ' is-active' : ''}` },
      SEG_ORD[idx] ?? `第 ${idx + 1} 段`,
    );
    btn.addEventListener('click', () => store.selectSegment(s.id, `加拿河${SEG_ORD[idx] ?? ''}`));
    return btn;
  });

  // 「經過哪些地方」只列地名並以「→」串起
  const placeChain: string[] = [];
  if (seg.from) placeChain.push(getPlaceName(seg.from));
  if (seg.from !== 'place-kanah' && seg.to !== 'place-kanah') placeChain.push('加拿河');
  if (seg.to) placeChain.push(getPlaceName(seg.to));
  const whereText = placeChain.join(' → ') || '加拿河';

  // 固定說法
  const hasDivergentReach =
    seg.id === 'seg-kanah-03' &&
    (GEOM.parts['seg-kanah-03/valley-2']?.drawing === 'dashed' ||
      Boolean(GEOM.valleyTrials?.kanah?.some((r) => r.possibleValleySwitch)));
  const howDrawn = hasDivergentReach
    ? DRAWING_DISPLAY['河谷的兩種走法']
    : (DRAWING_DISPLAY[seg.drawing] ?? seg.drawing);

  const howCertain = CONFIDENCE_DISPLAY[seg.confidence] ?? CONFIDENCE_DISPLAY['中'];

  const verBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '這張圖是怎麼畫的');
  verBtn.addEventListener('click', onOpenVersion);

  const cardContent = CONTENT[seg.id];

  return el(
    'article',
    { className: 'jld-card', 'data-segment-card': seg.id },
    cardHeader('以法蓮與瑪拿西之間・加拿河', ''),
    el('div', { className: 'jld-stepper' }, ...segTabs),
    el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verseText('書16:8'))}」（書16:8）`),
    el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verseText('書17:9'))}」（書17:9）`),
    el('dl', { className: 'jld-dl' },
      el('dt', null, '經過哪些地方'), el('dd', null, whereText),
      el('dt', null, '怎麼畫'), el('dd', null, howDrawn),
      el('dt', null, '有多確定'), el('dd', null, howCertain),
    ),
    el('details', { className: 'jld-details', 'data-layer': 'voices' },
      el('summary', null, '各家怎麼說'),
      el('div', { className: 'jld-details-body' },
        cardContent
          ? renderContentParagraphs(cardContent, undefined, onPlaceLink)
          : el('div', { className: 'jld-placeholder-box' }, '目前沒有註釋談到這一段。'),
      ),
    ),
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;' },
      el('a', { href: 'https://bible.fhl.net/LMAP/index.php?gid=034', target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, '在信望愛看〈書圖七〉（另開網頁）'),
      verBtn,
    ),
  );
}

export function renderTribeCard(
  tribeId: string,
  onOpenVersion: () => void,
  onPlaceLink?: PlaceLinkHandler,
): HTMLElement {
  const st = TRIBE_STYLES[tribeId];
  if (!st) return el('div');

  if (tribeId === 'allot-simeon') {
    const simeonGroups = CITY_GROUPS.filter((g) => g.tribeId === 'allot-simeon');
    const g1 = simeonGroups[0];
    const g2 = simeonGroups[1];
    const renderCityPills = (items: typeof g1.cities) =>
      el(
        'div',
        { style: 'display:flex;flex-wrap:wrap;gap:6px;' },
        ...items.map((item) => {
          const name = getPlaceName(item.placeId);
          const placed = Boolean(getPlaceCoord(item.placeId));
          if (!placed) {
            return el('span', { className: 'jld-badge-pill' }, `${name}（還找不到）`);
          }
          const btn = el('button', { type: 'button', className: 'jld-step-pill', 'data-place-ref': item.placeId }, name);
          btn.addEventListener('click', () => store.selectPlace(item.placeId, name));
          return btn;
        }),
      );

    const g1Placed = g1.cities.filter((c) => Boolean(getPlaceCoord(c.placeId))).length;
    const g2Placed = g2.cities.filter((c) => Boolean(getPlaceCoord(c.placeId))).length;
    const verBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '這張圖是怎麼畫的');
    verBtn.addEventListener('click', onOpenVersion);

    return el(
      'article',
      { className: 'jld-card', 'data-tribe-card': tribeId },
      cardHeader('西緬的城邑', '第二鬮・書19:1–9'),
      renderContentParagraphs(CONTENT['allot-simeon'], undefined, onPlaceLink),
      el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(verseText('書19:9'))}」（書19:9）`),
      el('dl', { className: 'jld-dl' },
        el('dt', null, '怎麼畫'), el('dd', null, DRAWING_DISPLAY['城邑群']),
        el('dt', null, '第一組（書19:2–6）'), el('dd', null, `${g1.statedCountText ?? '共十三座城'}（已標出 ${g1Placed} 座）`),
        el('dt', null, '第二組（書19:7）'), el('dd', null, `${g2.statedCountText ?? '共四座城'}（已標出 ${g2Placed} 座）`),
        el('dt', null, '村莊所及（書19:8）'), el('dd', null, '到巴拉比珥，就是南地的拉瑪'),
      ),
      el('div', { style: 'display:flex;flex-direction:column;gap:8px;' },
        el('strong', { style: 'font-size:13.5px;' }, '第一組城名（書19:2–6）'),
        renderCityPills(g1.cities),
        el('strong', { style: 'font-size:13.5px;' }, '第二組城名（書19:7）'),
        renderCityPills(g2.cities),
      ),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;' },
        el('a', { href: 'https://bible.fhl.net/LMAP/index.php?gid=036', target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, '在信望愛看〈書圖九〉（另開網頁）'),
        verBtn,
      ),
    );
  }

  const firstRef = st.refs[0].split('–')[0];
  const vt = verseText(firstRef);
  const tribeContent = CONTENT[tribeId];
  const cityGroups = getTribeCityGroups(tribeId);
  const groupPlaceIds = new Set(cityGroups.flatMap((g) => g.cities.map((c) => c.placeId)));
  const tribeGeom = GEOM.tribes[tribeId];
  const extraCityIds = [...new Set([
    ...(tribeGeom?.cityIds ?? []),
    ...(tribeGeom?.placeIds ?? []).filter((pid) => PLACE_BY_ID.get(pid)?.category === '城' || GEOM.places[pid]?.category === '城'),
  ])].filter((pid) =>
    !groupPlaceIds.has(pid) &&
    Boolean(getPlaceCoord(pid)) &&
    !NATURAL_BY_PLACE_ID.has(pid),
  );
  const totalCities = cityGroups.reduce((sum, g) => sum + g.cities.length, 0) + extraCityIds.length;

  const cityListEl = cityGroups.length || extraCityIds.length
    ? el(
        'details',
        { className: 'jld-details', open: totalCities <= 30 },
        el('summary', null, `所屬城邑清單（${totalCities} 筆）`),
        el(
          'div',
          { className: 'jld-details-body' },
          ...cityGroups.map((g) => {
            const cCount = g.cities.filter((c) => c.kind !== 'landmark').length;
            const lCount = g.cities.filter((c) => c.kind === 'landmark').length;
            const countDescParts: string[] = [];
            if (cCount > 0) countDescParts.push(`順讀列出 ${cCount} 座城`);
            if (lCount > 0) countDescParts.push(`沿界 ${lCount} 處`);
            const note = g.statedCountText
              ? `・經文寫${g.statedCountText}${g.statedCountValue !== undefined && g.statedCountValue !== cCount && countDescParts.length ? `（${countDescParts.join('、')}）` : ''}`
              : countDescParts.length
                ? `（${countDescParts.join('、')}）`
                : '（這節沒有逐城列名）';
            return el(
              'div',
              { style: 'display:flex;flex-direction:column;gap:6px;' },
              el('strong', { style: 'font-size:13px;color:var(--jld-ink-2);' }, `${g.name}（${g.ref}）${note}`),
              g.cities.length
                ? el(
                    'div',
                    { style: 'display:flex;flex-wrap:wrap;gap:6px;' },
                    ...g.cities.map((c) => {
                      const cname = getPlaceName(c.placeId);
                      const hasCoord = Boolean(getPlaceCoord(c.placeId));
                      if (!hasCoord) {
                        return el('span', { className: 'jld-badge-pill' }, `${cname}（還找不到）`);
                      }
                      const btn = el('button', { type: 'button', className: 'jld-step-pill', 'data-place-ref': c.placeId }, cname);
                      btn.addEventListener('click', () => store.selectPlace(c.placeId, cname));
                      return btn;
                    }),
                  )
                : el('span', { style: 'font-size:13px;color:var(--jld-ink-3);' }, '這節沒有逐城列名'),
            );
          }),
          extraCityIds.length
            ? el(
                'div',
                { style: 'display:flex;flex-direction:column;gap:6px;' },
                el('strong', { style: 'font-size:13px;color:var(--jld-ink-2);' }, `其餘經文提及城邑（${extraCityIds.length} 處）`),
                el(
                  'div',
                  { style: 'display:flex;flex-wrap:wrap;gap:6px;' },
                  ...extraCityIds.map((pid) => {
                    const cname = getPlaceName(pid);
                    const btn = el('button', { type: 'button', className: 'jld-step-pill', 'data-place-ref': pid }, cname);
                    btn.addEventListener('click', () => store.selectPlace(pid, cname));
                    return btn;
                  }),
                ),
              )
            : null,
        ),
      )
    : null;

  const verBtn = el('button', { type: 'button', className: 'jld-btn jld-btn--sm' }, '這張圖是怎麼畫的');
  verBtn.addEventListener('click', onOpenVersion);

  return el(
    'article',
    { className: 'jld-card', 'data-tribe-card': tribeId },
    cardHeader(st.name, `${st.stage}${st.lot ? `・第${st.lot}鬮` : ''}（${st.refs.join('、')}）`),
    tribeContent ? renderContentParagraphs(tribeContent, undefined, onPlaceLink) : null,
    vt ? el('blockquote', { className: 'jld-verse-quote' }, `「${formatInnerQuotes(vt)}」（${firstRef}）`) : null,
    el('dl', { className: 'jld-dl' },
      el('dt', null, '怎麼畫'), el('dd', null, st.drawType),
    ),
    cityListEl,
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;' },
      el('a', { href: entryUrlForId(tribeId) ?? entryUrl('人物', st.name), target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' }, '查看完整條目（另開網頁）'),
      verBtn,
    ),
  );
}
