/** 本站穩定識別碼。地名同名仍各有自己的碼，改版沿用舊碼。 */
export type Id = string
/** 書卷簡稱、章與節，連續範圍用 –，例如書18:11–28。 */
export type Reference = string
export type EvidenceKind = '經文明說' | '綜合整理' | '註釋解讀' | '經文沒說'
export type Confidence = '高' | '中' | '低' | '未定'
export type Clan = '亞倫子孫' | '哥轄其餘的子孫' | '革順' | '米拉利'
export type Lot = 1 | 2 | 3 | 4 | 5 | 6 | 7
export type Bank = '河東' | '河西'

/** 每份文字來源保留自己的身分。STEP 只作原文證據。 */
export type Attribution =
  | { /** 出處的名稱或註釋代號。 */ source: '和合本' | 'CT' | 'KC' | 'BH' | 'STEP' | '本庫' }
  | { /** 拾穗。 */ source: 'GT'; /** 該段末尾的具名來源，無署名填空值。 */ subsource: string | null }
  | { /** 信望愛地圖解說。 */ source: 'FHL'; /** 原圖外連。 */ url: string }

/** 經文與註釋使用同一定位方式。行號從一開始，一筆引句限同一行。 */
export type Citation = Attribution & {
  /** 本筆直接相關的經節。 */ ref: Reference
  /** 相對於知識庫根目錄的正式來源檔，使用正斜線。 */ file: string
  /** 原句所在的實體行號。 */ line: number
  /** 原檔連續片段，含原有拼字、符號與空格。 */ quote: string
}

export type Evidence = Citation & {
  /** 可由多筆資料共用的證據編號。 */ id: Id
  /** 標明敘述與引文的關係；經文沒說時引的是受查的經文。 */ kind: EvidenceKind
}

export interface DataRecord {
  /** 同時作為 content/ 中讀者文字的對應鍵。 */ id: Id
  /** 支持這筆資料的證據編號，至少一筆。 */ evidenceIds: [Id, ...Id[]]
}

export interface MapSource {
  /** 資料集或原檔識別碼。 */ id: Id
  /** 完整出處或編製者。 */ name: string
  /** 上游版本、日期或內容雜湊。 */ revision: string
  /** 授權及必要署名。 */ attribution: string
  /** 原始來源網址或庫內相對路徑。 */ locator: string
}

export interface Reconstruction {
  /** 重建版號，與跨版共用的界段編號分開。 */ id: Id
  /** 圖例標示的版名。 */ label: string
  /** 編製日期，格式為年-月-日。 */ date: string
  /** 本版實際使用的來源及版本。 */ sources: MapSource[]
}

export type Allotment = DataRecord & {
  /** 受分者。瑪拿西兩岸的單元各自有穩定編號。 */ holder: string
  /** 分地的階段。 */ stage: '河東' | '吉甲' | '示羅'
  /** 只為示羅七鬮編號，其他情況留空。 */ lot: Lot | null
  /** 分配所在經節。 */ refs: Reference[]
} & (
  | { /** 支派地理單元。 */ kind: '支派'; /** 在約但河哪一岸。 */ bank: Bank }
  | { /** 個人產業。 */ kind: '個人'; /** 此人所得地點。 */ placeId: Id;
      /** 具體分得的部分。 */ portion: '田地村莊' | '城' }
)

/** 編製階段的地名表。逐幕取 allRefs，顯示名稱取 name。 */
export interface PlaceSpecification {
  id: Id
  name: string
  aliases: string[]
  /** 主名逐字出現的章節。異名另有各自的回指。 */
  refs: Reference[]
  aliasRefs: Record<string, Reference[]>
  allRefs: Reference[]
  category: '城' | '村莊' | '地區' | '河' | '海' | '谷' | '溪' | '山' | '泉' | '曠野' | '其他'
  step: string
  stepSource: { ref: Reference; file: string; line: number }
  ob: string | null
  entry: EntryLink | null
  supplement?: boolean
  note?: string
}

export interface EntryLink {
  /** link_folder 中的實際分類資料夾。 */ type: string
  /** 條目檔名，不含副檔名；同名限定詞須保留。 */ name: string
}

/** 以十進位度表示的 WGS84 座標。 */
export type Coordinate = readonly [longitude: number, latitude: number]
export interface Candidate {
  /** 上游古地名識別碼。 */ ancientId: string
  /** 此一現代位置候選的識別碼。 */ id: string
  /** 上游候選名稱。 */ name: string
  /** 候選是城址、地區或其他種類。 */ type: string
  /** 上游排序分數，未提供則留空。 */ score: number | null
  /** 上游座標；只有名稱時留空。 */ coordinate: Coordinate | null
  /** 可回溯的資料來源，來自同一書目的轉錄共用一條來源鏈。 */ sourceIds: Id[]
}

export type Placement =
  | { /** 沒有可靠定位，只進名冊。 */ mode: '不詳' }
  | { /** 選取一個有證據的現代候選。 */ mode: '點';
      /** 採用的候選編號。 */ candidateId: Id }
  | { /** 同一帶的候選，另可顯示淡範圍圈。 */ mode: '一帶';
      /** 用來計算中間位置的候選，跨距至多 25 公里。 */ candidateIds: [Id, Id, ...Id[]];
      /** 這組候選間的最大兩點距離（公里）。 */ spanKm: number }

export interface Place extends DataRecord {
  /** 經文使用的中文名。 */ name: string
  /** 有出處的其他名稱。 */ aliases: string[]
  /** STEP 的英文名稱或詞組；未能取得時留空。 */ stepEnglish: string | null
  /** 這個實體出現的經節，用於同名消歧。 */ refs: Reference[]
  /** Sol 比對經節與名稱後填入的 OpenBible 候選。 */ candidates: Candidate[]
  /** 採用的位置模式及相應候選。 */ placement: Placement
  /** 位置規則算出的可信度。 */ confidence: Confidence
  /** 證據取捨或無法定位的具體理由。 */ reason: string
  /** 僅在選取本地點時顯示的其他候選。 */ alternativeIds: Id[]
  /** 此次位置裁決的重建版號。 */ versionId: Id
  /** 可連到的本庫條目。 */ entries: EntryLink[]
}

export interface SegmentSide {
  /** 相鄰的支派地理單元編號。 */ allotmentId: Id
  /** 這一側支派的經文定位。 */ ref: Reference
}

export interface BoundarySegment extends DataRecord {
  /** 此版地圖的重建代號。 */ versionId: Id
  /** 一般界段屬一支派，共界只存一次。 */ owners: [SegmentSide] | [SegmentSide, SegmentSide]
  /** 經文描述的方向或側別。 */ direction: string
  /** 起點的地名編號；未具名的接點可留空。 */ from: Id | null
  /** 終點的地名編號；未具名的接點可留空。 */ to: Id | null
  /** 經文給定的空間關係。 */ relation: '到達' | '經過' | '貼近' | '沿地物' | '河側' | '不詳' | '沿河' | '沿岸' | '沿谷' | '水界' | '範圍' | '接壤'
  /** 關係所據的水體、谷或泉。relation 區分循線、側向與終點。 */
  watercourseId?: Id
  landmarkIds?: Id[]
  describedFor?: string
  parallelRef?: Reference
  /** 描寫這一段的逐字經文及行號。 */ verses: Citation[]
  /** 這一版實際採用的畫法。 */ drawing: '短虛線' | '側繞' | '沿谷線' | '側向標示' | '淡點線' | '斷開' | '沿河道' | '沿海岸'
  /** 本段幾何使用的地形、水系或候選位置來源。 */ sourceIds: Id[]
  /** 實算時記下投影、吸附半徑、走廊寬度、匯流門檻等具名參數及單位。 */ parameters: Record<string, string | number | boolean>
  /** 起終點的定位可信度，各自評估。 */ endpointConfidence: [Confidence, Confidence]
  /** 線段走向的可信度，與端點分開。 */ courseConfidence: Confidence
  /** 選擇此畫法、降級或留斷口的理由。 */ reason: string
  /** 指向共用開放弧段；尚未定線或只有方向時留空。 */ arcId: Id | null
}

/** 填色資料獨立於界段，斷口不得以閉合線段補齊。 */
export interface FillArea extends DataRecord {
  /** 所屬支派單元。 */ allotmentId: Id
  /** 版號。 */ versionId: Id
  /** 經批准的填色幾何；城群只用離散城點光暈。 */ geometryId: Id
  /** 允許使用的填色形式。 */ mode: '面' | '城點光暈'
}

export interface CityList extends DataRecord {
  /** 所屬支派地理單元。 */ allotmentId: Id
  /** 列城的經節範圍。 */ ref: Reference
  /** 按經文提名順序保存；陣列首項是第一座。 */ placeIds: Id[]
  /** 經文寫的總數原句，未報數留空；不依陣列長度重算。 */ statedTotal: Citation | null
}

export type ChroniclesMatch =
  | { /** 經原文支持的對讀程度。 */ status: '確定' | '對應不確定';
      /** 代上6 所用名稱的逐字片段。 */ name: string;
      /** 所引代上經節。 */ ref: Reference;
      /** 兩份名單的同名、異名或其他對讀依據。 */ basis: string;
      /** 各說的經文或具名註釋證據。 */ evidenceIds: Id[] }
  | { /** 該組未列可辨名稱。 */ status: '代上6 沒有列';
      /** 缺列用空值。 */ name: null;
      /** 已核對的清單範圍。 */ ref: Reference;
      /** 缺列理由；有不同解釋可並列記錄。 */ basis: string;
      /** 支持這個判斷的證據。 */ evidenceIds: Id[] }

export interface LeviteCity extends DataRecord {
  /** 實際城址的獨立編號；分配紀錄按本筆 id 計數。 */ placeId: Id
  /** 書21 所寫的城名。 */ name: string
  /** 給城支派的地理單元編號。猶大、西緬合給時兩者都填。 */ donors: [Id, ...Id[]]
  /** 受城宗族。 */ clan: Clan
  /** 是否連同屬城郊野。 */ pasture: boolean
  /** 是否列於書20:7–8。 */ refuge: boolean
  /** 書21 逐城經節。 */ ref: Reference
  /** 各說並列，缺列也保留一筆。 */ chronicles: [ChroniclesMatch, ...ChroniclesMatch[]]
}

export interface PlaceRelation extends DataRecord {
  /** 同一城可參與多筆關係。 */ placeId: Id
  /** 關係涉及的部分或用途。 */ role: '城與郊野' | '田地村莊' | '逃城'
  /** 領受者，逃城用途無專屬領受者。 */ recipient: string | null
  /** 本項關係的經文。 */ ref: Reference
}

export interface PossessionEvent extends DataRecord {
  /** 經文敘事所屬書卷，供士師記對照開關使用。 */ book: '書' | '士'
  /** 單一動作的經節。 */ ref: Reference
  /** 經文提及的支派。 */ tribes: Id[]
  /** 居民的經文稱呼。 */ residents: string
  /** 一筆只記一個動作，同城可重複。 */ action: '沒有趕出' | '同住' | '服苦' | '攻取' | '仍有存留' | '未得'
  /** 動作發生的城或地區，可涵蓋多地。 */ placeIds: [Id, ...Id[]]
}

export type ContentPart =
  | { /** 正文或不加引號的具名轉述。 */ text: string }
  | (Citation & { /** 英文註釋的出處。 */ source: 'KC' | 'BH'; /** 緊接英文原句的繁中翻譯。 */ translation: string })
  | (Citation & { /** 中文、原文及其他庫內出處。 */ source: Exclude<Attribution['source'], 'KC' | 'BH'> })

export interface RefugeCity extends DataRecord {
  /** 與利未城分配紀錄共用的地點。 */ placeId: Id
  /** 城所在的河岸。 */ bank: Bank
  /** 書20 指定逃城的經節。 */ ref: Reference
}

export interface ContentCard {
  /** 對應資料或分幕的穩定編號。 */ id: Id
  /** 每段只談一個重點，依序顯示。 */ paragraphs: {
    /** 段落所據的證據包編號。 */ evidenceIds: [Id, ...Id[]]
    /** 段內文字與逐字引句的顯示順序。 */ parts: ContentPart[]
  }[]
}
