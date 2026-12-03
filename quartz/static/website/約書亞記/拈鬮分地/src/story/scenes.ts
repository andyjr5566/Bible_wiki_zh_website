import { LOT_TRIBE_ORDER, TRIBE_STYLES } from '../ui/data';

export interface SceneDef {
  scene: number;
  id: string;
  refRange: string;
  title: string;
  verseKeys: string[];
  extraVerseKeys?: string[];
  camera: readonly [number, number, number, number];
  mobileCamera?: readonly [number, number, number, number];
  contentId: string;
  nextHint: string;
  longScrub?: boolean;
}

export const SCENES: SceneDef[] = [
  {
    scene: 1, id: 'scene-01', refRange: '書13:1–7', title: '還有許多未得之地',
    verseKeys: ['書13:1', '書13:6'],
    extraVerseKeys: ['書13:2', '書13:3', '書13:4', '書13:5'],
    camera: [31.38, 34.26, 31.94, 35.02],
    mobileCamera: [31.38, 34.26, 31.94, 35.02],
    contentId: 'scene-01',
    nextHint: '河東兩個半支派（書13:8–33）',
    longScrub: true,
  },
  {
    scene: 2, id: 'scene-02', refRange: '書13:8–33', title: '河東兩個半支派',
    verseKeys: ['書13:8'],
    extraVerseKeys: ['書13:14', '書13:16', '書13:23', '書13:25', '書13:30', '書13:33'],
    camera: [31.05, 34.7, 33.48, 36.6],
    contentId: 'scene-02',
    nextHint: '吉甲・迦勒求希伯崙（書14）',
  },
  {
    scene: 3, id: 'scene-03', refRange: '書14', title: '吉甲・迦勒求希伯崙',
    verseKeys: ['書14:12', '書14:13'],
    extraVerseKeys: ['書14:6'],
    camera: [30.48, 34.25, 32.15, 35.80],
    contentId: 'scene-03',
    nextHint: '猶大的四界與城邑（書15）',
  },
  {
    scene: 4, id: 'scene-04', refRange: '書15', title: '猶大的四界與城邑',
    verseKeys: ['書15:1'],
    extraVerseKeys: ['書15:4', '書15:8', '書15:12', '書15:63'],
    camera: [30.52, 33.62, 32.12, 35.85],
    contentId: 'scene-04',
    nextHint: '約瑟家：以法蓮與瑪拿西（書16–17）',
  },
  {
    scene: 5, id: 'scene-05', refRange: '書16–17', title: '約瑟家：以法蓮與瑪拿西',
    verseKeys: ['書16:1', '書17:14'],
    extraVerseKeys: ['書16:8', '書16:10', '書17:9'],
    camera: [31.7, 34.5, 32.8, 35.8],
    contentId: 'scene-05',
    nextHint: '示羅設會幕・七支派仍耽延（書18:1–3）',
  },
  {
    scene: 6, id: 'scene-06', refRange: '書18:1–3', title: '示羅設會幕・七支派仍耽延',
    verseKeys: ['書18:1', '書18:2', '書18:3'],
    camera: [30.9, 33.7, 33.7, 36.3],
    contentId: 'scene-06',
    nextHint: '二十一人走遍那地（書18:4–9）',
  },
  {
    scene: 7, id: 'scene-07', refRange: '書18:4–9', title: '二十一人走遍那地',
    verseKeys: ['書18:8'],
    camera: [30.9, 33.7, 33.7, 36.3],
    contentId: 'scene-07',
    nextHint: '寫在冊子上的七分（書18:9）',
    longScrub: true,
  },
  {
    scene: 8, id: 'scene-08', refRange: '書18:9', title: '按城邑分作七分寫在冊子',
    verseKeys: ['書18:9'],
    camera: [30.9, 33.7, 33.7, 36.3],
    contentId: 'scene-08',
    nextHint: '二十一人帶冊回示羅（書18:9–10）',
  },
  {
    scene: 9, id: 'scene-09', refRange: '書18:9–10', title: '二十一人帶冊回示羅',
    verseKeys: ['書18:10'],
    camera: [31.0, 33.8, 33.6, 36.2],
    contentId: 'scene-09',
    nextHint: '第一鬮：便雅憫（書18:11）',
    longScrub: true,
  },
  {
    scene: 10, id: 'scene-10', refRange: '書18:11–28', title: '第一鬮：便雅憫',
    verseKeys: ['書18:11'],
    extraVerseKeys: ['書18:16', '書18:19'],
    camera: [31.37, 34.72, 32.48, 35.75],
    contentId: 'scene-10',
    nextHint: '第二鬮：西緬（書19:1）',
  },
  {
    scene: 11, id: 'scene-11', refRange: '書19:1–9', title: '第二鬮：西緬',
    verseKeys: ['書19:1', '書19:9'],
    camera: [30.9, 34.3, 31.7, 35.4],
    contentId: 'scene-11',
    nextHint: '第三鬮：西布倫（書19:10）',
  },
  {
    scene: 12, id: 'scene-12', refRange: '書19:10–16', title: '第三鬮：西布倫',
    verseKeys: ['書19:10'],
    camera: [32.4, 34.9, 33.1, 35.7],
    contentId: 'scene-12',
    nextHint: '第四鬮：以薩迦（書19:17）',
  },
  {
    scene: 13, id: 'scene-13', refRange: '書19:17–23', title: '第四鬮：以薩迦',
    verseKeys: ['書19:17', '書19:22'],
    camera: [32.36, 35.15, 32.82, 35.68],
    mobileCamera: [32.42, 35.22, 32.78, 35.62],
    contentId: 'scene-13',
    nextHint: '第五鬮：亞設（書19:24）',
  },
  {
    scene: 14, id: 'scene-14', refRange: '書19:24–31', title: '第五鬮：亞設',
    verseKeys: ['書19:24'],
    extraVerseKeys: ['書19:29'],
    camera: [32.62, 34.94, 33.62, 35.50],
    mobileCamera: [32.64, 34.96, 33.12, 35.38],
    contentId: 'scene-14',
    nextHint: '第六鬮：拿弗他利（書19:32）',
  },
  {
    scene: 15, id: 'scene-15', refRange: '書19:32–39', title: '第六鬮：拿弗他利',
    verseKeys: ['書19:32'],
    camera: [32.6, 35.1, 33.7, 35.9],
    mobileCamera: [32.6, 34.72, 33.65, 35.72],
    contentId: 'scene-15',
    nextHint: '第七鬮：但（書19:40）',
  },
  {
    scene: 16, id: 'scene-16', refRange: '書19:40–48', title: '第七鬮：但',
    verseKeys: ['書19:40', '書19:47'],
    camera: [31.45, 34.4, 33.42, 35.85],
    contentId: 'scene-16',
    nextHint: '七鬮的結果總覽',
  },
  {
    scene: 17, id: 'scene-17', refRange: '書18:11–19:48', title: '七鬮的結果',
    verseKeys: [],
    camera: [30.75, 33.75, 33.75, 36.25],
    mobileCamera: [31.02, 34.35, 32.35, 35.62],
    contentId: 'scene-17',
    nextHint: '約書亞得亭拿西拉（書19:49–51）',
  },
  {
    scene: 18, id: 'scene-18', refRange: '書19:49–51', title: '約書亞得亭拿西拉',
    verseKeys: ['書19:49', '書19:50', '書19:51'],
    camera: [31.7, 34.7, 32.4, 35.6],
    contentId: 'scene-18',
    nextHint: '六座逃城（書20）',
  },
  {
    scene: 19, id: 'scene-19', refRange: '書20', title: '六座逃城',
    verseKeys: ['書20:7', '書20:8'],
    camera: [31.22, 34.48, 33.42, 36.35],
    contentId: 'scene-19',
    nextHint: '利未人的四十八城（書21）',
  },
  {
    scene: 20, id: 'scene-20', refRange: '書21:1–42', title: '利未人的四十八城',
    verseKeys: ['書21:41'],
    camera: [31.0, 33.85, 33.5, 36.35],
    contentId: 'scene-20',
    nextHint: '結語・全地賜給以色列人（書21:43–45）',
  },
  {
    scene: 21, id: 'scene-21', refRange: '書21:43–45', title: '結語・全地賜給以色列人',
    verseKeys: ['書21:43', '書21:44', '書21:45'],
    camera: [30.8, 33.75, 33.8, 36.5],
    contentId: 'scene-21',
    nextHint: '進入下方互動地圖',
  },
];

export const LOT_CAMERA: Record<string, readonly [number, number, number, number]> = {
  'allot-benjamin': [31.5, 34.7, 32.3, 35.7],
  'allot-simeon': [30.9, 34.3, 31.7, 35.4],
  'allot-zebulun': [32.4, 34.9, 33.1, 35.7],
  'allot-issachar': [32.36, 35.15, 32.82, 35.68],
  'allot-asher': [32.62, 34.94, 33.62, 35.50],
  'allot-naphtali': [32.6, 35.1, 33.7, 35.9],
  'allot-dan': [31.5, 34.6, 32.3, 35.3],
};

export function getSceneCamera(
  def: SceneDef,
  isMobile: boolean,
  progress: number,
): readonly [number, number, number, number] {
  if (def.scene === 1) {
    return progress >= 0.45 ? [32.85, 34.80, 34.38, 36.52] : [31.38, 34.26, 31.94, 35.02];
  }
  if (isMobile) {
    if (def.scene === 14) {
      return progress >= 0.48 ? [32.84, 34.98, 33.60, 35.48] : [32.64, 34.96, 33.12, 35.38];
    }
    if (def.scene === 17) {
      return progress >= 0.48 ? [32.32, 34.86, 33.38, 35.70] : [31.02, 34.35, 32.35, 35.62];
    }
    if (def.mobileCamera) return def.mobileCamera;
  }
  return def.camera;
}

export function getLotMeta(lotIndex: number) {
  const id = LOT_TRIBE_ORDER[lotIndex];
  return TRIBE_STYLES[id];
}
