import type { ChapterRef, InteractiveRegistry } from "./interactiveSites"

function refs(book: number, chapters: number[]): ChapterRef[] {
  return chapters.map((chapter) => ({ book, chapter }))
}

const base = "https://example.test/interactive"
export const registry: InteractiveRegistry = {
  base,
  warnings: [],
  sites: [
    {
      key: "出埃及記/第25章",
      title: "照山上的樣式",
      description: "出埃及記 25–27 章互動導覽。",
      type: "場景導覽",
      scope: "narrow",
      primary: {"book": 2, "chapter": 25},
      chapters: [
        ...refs(2, [25, 26, 27]),
      ],
      url: `${base}/%E5%87%BA%E5%9F%83%E5%8F%8A%E8%A8%98/%E7%AC%AC25%E7%AB%A0/`,
      cover: `${base}/covers/%E5%87%BA%E5%9F%83%E5%8F%8A%E8%A8%98-%E7%AC%AC25%E7%AB%A0.webp`,
    },
    {
      key: "民數記/第2章",
      title: "環繞會幕",
      description: "看十二支派如何安營。",
      type: "互動地圖",
      scope: "narrow",
      primary: {"book": 4, "chapter": 2},
      chapters: [
        ...refs(4, [2, 10]),
      ],
      url: `${base}/%E6%B0%91%E6%95%B8%E8%A8%98/%E7%AC%AC2%E7%AB%A0/`,
    },
    {
      key: "民數記/第33章",
      title: "曠野四十二站",
      description: "沿著曠野路線探索。",
      type: "互動地圖",
      scope: "narrow",
      primary: {"book": 4, "chapter": 33},
      chapters: [
        ...refs(4, [33]),
      ],
      url: `${base}/%E6%B0%91%E6%95%B8%E8%A8%98/%E7%AC%AC33%E7%AB%A0/`,
    },
    {
      key: "全聖經/亞當到耶穌",
      title: "從亞當到耶穌",
      description: "從亞當看見通往耶穌的家譜與支系。",
      type: "家譜",
      scope: "wide",
      chapters: [
        ...refs(1, [4, 5, 11]),
        ...refs(2, [6]),
        ...refs(8, [4]),
        ...refs(42, [3]),
      ],
      url: `${base}/%E5%85%A8%E8%81%96%E7%B6%93/%E4%BA%9E%E7%95%B6%E5%88%B0%E8%80%B6%E7%A9%8C/`,
      cover: `${base}/covers/%E5%85%A8%E8%81%96%E7%B6%93-%E4%BA%9E%E7%95%B6%E5%88%B0%E8%80%B6%E7%A9%8C.webp`,
    },
    {
      key: "利未記/第11章",
      title: "潔淨與不潔淨",
      description: "利未記 11–15 章互動導覽。",
      type: "場景導覽",
      scope: "narrow",
      primary: {"book": 3, "chapter": 11},
      chapters: [
        ...refs(3, [11, 12, 13, 14, 15]),
      ],
      url: `${base}/%E5%88%A9%E6%9C%AA%E8%A8%98/%E7%AC%AC11%E7%AB%A0/`,
      cover: `${base}/covers/%E5%88%A9%E6%9C%AA%E8%A8%98-%E7%AC%AC11%E7%AB%A0.webp`,
    },
    {
      key: "利未記/第1章",
      title: "會幕前的一天",
      description: "利未記 1–9 章互動導覽。",
      type: "場景導覽",
      scope: "narrow",
      primary: {"book": 3, "chapter": 1},
      chapters: [
        ...refs(3, [1, 2, 3, 4, 5, 6, 7, 8, 9]),
      ],
      url: `${base}/%E5%88%A9%E6%9C%AA%E8%A8%98/%E7%AC%AC1%E7%AB%A0/`,
      cover: `${base}/covers/%E5%88%A9%E6%9C%AA%E8%A8%98-%E7%AC%AC1%E7%AB%A0.webp`,
    },
    {
      key: "創世記/第6章",
      title: "方舟",
      description: "挪亞、方舟、洪水與雲中的虹。",
      type: "場景導覽",
      scope: "narrow",
      primary: {"book": 1, "chapter": 6},
      chapters: [
        ...refs(1, [6, 7, 8, 9]),
      ],
      url: `${base}/%E5%89%B5%E4%B8%96%E8%A8%98/%E7%AC%AC6%E7%AB%A0/`,
    },
    {
      key: "摩西五經/律法地圖",
      title: "摩西五經的律法",
      description: "按經文查閱摩西五經的律法。",
      type: "查詢工具",
      scope: "wide",
      chapters: [
        ...refs(1, [1, 2, 9, 17, 32]),
        ...refs(2, [12, 13, 16, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29, 30, 31, 34, 35]),
        ...refs(3, [1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27]),
        ...refs(4, [5, 6, 8, 9, 10, 15, 18, 19, 27, 28, 29, 30, 31, 33, 35, 36]),
        ...refs(5, [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 31]),
      ],
      url: `${base}/%E6%91%A9%E8%A5%BF%E4%BA%94%E7%B6%93/%E5%BE%8B%E6%B3%95%E5%9C%B0%E5%9C%96/`,
      cover: `${base}/covers/%E6%91%A9%E8%A5%BF%E4%BA%94%E7%B6%93-%E5%BE%8B%E6%B3%95%E5%9C%B0%E5%9C%96.webp`,
      deepLink: "#/ref/{short}{chapter}",
      deepLabel: "直接跳到「{book} {chapter} 章」的律法",
    },
    {
      key: "摩西五經/耶和華的節期",
      title: "耶和華的節期",
      description: "沿著經文看節期。",
      type: "年曆導覽",
      scope: "wide",
      chapters: [
        ...refs(2, [12, 13, 20, 23, 34]),
        ...refs(3, [16, 23, 25]),
        ...refs(4, [9, 28, 29]),
        ...refs(5, [15, 16, 31]),
      ],
      url: `${base}/%E6%91%A9%E8%A5%BF%E4%BA%94%E7%B6%93/%E8%80%B6%E5%92%8C%E8%8F%AF%E7%9A%84%E7%AF%80%E6%9C%9F/`,
      cover: `${base}/covers/%E6%91%A9%E8%A5%BF%E4%BA%94%E7%B6%93-%E8%80%B6%E5%92%8C%E8%8F%AF%E7%9A%84%E7%AF%80%E6%9C%9F.webp`,
    },
  ],
}
