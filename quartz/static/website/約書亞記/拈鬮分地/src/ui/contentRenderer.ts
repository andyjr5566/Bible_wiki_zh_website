import type { ContentCard, ContentPart } from '../data/types';
import {
  PLACE_NAME_REGEX,
  PLACE_SURFACE_TO_IDS,
  TRIBE_OR_GENERIC_SKIP,
  resolvePlaceSurface,
  type PlaceLinkContext,
} from './data';
import { el } from './dom';

export type PlaceLinkHandler = (placeId: string | null, mode?: 'hover' | 'tap' | 'leave') => void;

let recentTouchInput = false;
let pointerDownPos: { x: number; y: number; scrollY: number; isTouch: boolean } | null = null;
let dragScrolledSinceDown = false;
let inputModalityBound = false;

function ensureInputModalityListeners() {
  if (inputModalityBound || typeof window === 'undefined') return;
  inputModalityBound = true;
  document.addEventListener(
    'pointerdown',
    (e) => {
      const isTouch = e.pointerType === 'touch';
      recentTouchInput = isTouch;
      pointerDownPos = { x: e.clientX, y: e.clientY, scrollY: window.scrollY, isTouch };
      dragScrolledSinceDown = false;
    },
    { capture: true, passive: true },
  );
  const resetDragSoon = () => {
    pointerDownPos = null;
    window.setTimeout(() => {
      dragScrolledSinceDown = false;
    }, 80);
  };
  document.addEventListener('pointerup', resetDragSoon, { capture: true, passive: true });
  document.addEventListener('pointercancel', resetDragSoon, { capture: true, passive: true });
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        recentTouchInput = false;
      } else if (pointerDownPos && pointerDownPos.isTouch) {
        if (
          Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 8 ||
          Math.abs(window.scrollY - pointerDownPos.scrollY) > 6
        ) {
          dragScrolledSinceDown = true;
        }
      }
    },
    { capture: true, passive: true },
  );
  window.addEventListener(
    'scroll',
    () => {
      if (pointerDownPos && Math.abs(window.scrollY - pointerDownPos.scrollY) > 6) {
        dragScrolledSinceDown = true;
      }
    },
    { passive: true },
  );
  document.addEventListener(
    'keydown',
    () => {
      recentTouchInput = false;
      dragScrolledSinceDown = false;
    },
    { capture: true, passive: true },
  );
}

export function appendPlaceLinkedText(
  target: HTMLElement,
  text: string,
  extraNames: readonly { name: string; placeId: string }[] = [],
  onLink?: PlaceLinkHandler,
  ctx?: PlaceLinkContext,
) {
  if (!onLink || (!PLACE_NAME_REGEX && !extraNames.length)) {
    target.append(document.createTextNode(text));
    return;
  }

  let re = PLACE_NAME_REGEX;
  const candidateMap = new Map<string, string[]>();
  for (const [k, ids] of PLACE_SURFACE_TO_IDS.entries()) {
    candidateMap.set(k, [...ids]);
  }

  if (extraNames.length) {
    const extraList: string[] = [];
    for (const item of extraNames) {
      if (item.name.length >= 2 && !TRIBE_OR_GENERIC_SKIP.has(item.name)) {
        const arr = candidateMap.get(item.name) ?? [];
        if (!arr.includes(item.placeId)) arr.push(item.placeId);
        candidateMap.set(item.name, arr);
        extraList.push(item.name);
      }
    }
    if (extraList.length) {
      const all = [...new Set([...candidateMap.keys(), ...extraList])].sort((a, b) => b.length - a.length);
      const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      re = new RegExp(`(${all.map(esc).join('|')})`, 'g');
    }
  }

  if (!re) {
    target.append(document.createTextNode(text));
    return;
  }

  let lastIdx = 0;
  for (const m of text.matchAll(re)) {
    const idx = m.index ?? 0;
    const around = text.slice(Math.max(0, idx - 24), idx + m[0].length + 24);
    const pid = resolvePlaceSurface(m[0], candidateMap.get(m[0]) ?? [], ctx, around);
    if (!pid) continue;
    if (idx > lastIdx) {
      target.append(document.createTextNode(text.slice(lastIdx, idx)));
    }
    ensureInputModalityListeners();
    const btn = el(
      'button',
      {
        type: 'button',
        className: 'jld-place-ref',
        'data-place-ref': pid,
      },
      m[0],
    );
    btn.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch' && !recentTouchInput) onLink(pid, 'hover');
    });
    btn.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch' && !recentTouchInput) onLink(null, 'leave');
    });
    btn.addEventListener('focus', () => {
      if (!recentTouchInput && btn.matches(':focus-visible')) onLink(pid, 'hover');
    });
    btn.addEventListener('blur', () => onLink(null, 'leave'));
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (dragScrolledSinceDown) {
        dragScrolledSinceDown = false;
        return;
      }
      onLink(pid, 'tap');
    });
    target.append(btn);
    lastIdx = idx + m[0].length;
  }
  if (lastIdx < text.length) {
    target.append(document.createTextNode(text.slice(lastIdx)));
  }
}

export function formatInnerQuotes(text: string): string {
  return text.replace(/「/g, '『').replace(/」/g, '』');
}

const SOURCE_CODE_MAP: Record<string, string> = {
  CT: '黃迦勒',
  GT: '拾穗',
  KC: 'KingComments',
  BH: 'BibleHub',
};

export function replaceSourceCodes(text: string): string {
  return text.replace(/(?<![A-Za-z])(CT|GT|KC|BH)(?![A-Za-z])/g, (code) => SOURCE_CODE_MAP[code] ?? code);
}

function formatAttribution(part: Exclude<ContentPart, { text: string }>): HTMLElement {
  if (part.source === '和合本') {
    return el('span', { className: 'jld-source-attr' }, `（${part.ref}）`);
  }
  if (part.source === 'CT') {
    return el('span', { className: 'jld-source-attr' }, `（黃迦勒・${part.ref}）`);
  }
  if (part.source === 'GT') {
    const sub = part.subsource ? `拾穗・${part.subsource}` : '拾穗';
    return el('span', { className: 'jld-source-attr' }, `（${sub}・${part.ref}）`);
  }
  if (part.source === 'KC') {
    return el('span', { className: 'jld-source-attr' }, `（KingComments・${part.ref}）`);
  }
  if (part.source === 'BH') {
    return el('span', { className: 'jld-source-attr' }, `（BibleHub・${part.ref}）`);
  }
  if (part.source === 'FHL') {
    return el(
      'span',
      { className: 'jld-source-attr' },
      '（',
      el(
        'a',
        { href: part.url, target: '_blank', rel: 'noopener noreferrer', className: 'jld-link-btn' },
        `信望愛聖經地圖・${part.ref}`,
      ),
      '）',
    );
  }
  return el('span', { className: 'jld-source-attr' }, `（${part.source}・${part.ref}）`);
}

export function renderContentParagraphs(
  card: ContentCard | undefined,
  fallbackText?: string,
  onPlaceLink?: PlaceLinkHandler,
  ctx?: PlaceLinkContext,
): HTMLElement {
  const wrap = el('div', { className: 'jld-prose-card' });
  if (!card) {
    if (fallbackText) {
      wrap.append(el('div', { className: 'jld-placeholder-box' }, fallbackText));
    }
    return wrap;
  }

  const effCtx: PlaceLinkContext = { cardId: card.id, ...ctx };
  for (const para of card.paragraphs) {
    const p = el('p');
    for (const part of para.parts) {
      if ('text' in part) {
        appendPlaceLinkedText(p, replaceSourceCodes(part.text), [], onPlaceLink, effCtx);
      } else if (part.source === 'KC' || part.source === 'BH') {
        p.append(
          el('span', { className: 'jld-quote-en' }, `「${formatInnerQuotes(part.quote)}」`),
          el('span', { className: 'jld-quote-tr' }, `（${replaceSourceCodes(part.translation)}）`),
          formatAttribution(part),
        );
      } else {
        p.append(
          document.createTextNode(`「${formatInnerQuotes(part.quote)}」`),
          formatAttribution(part),
        );
      }
    }
    wrap.append(p);
  }
  return wrap;
}
