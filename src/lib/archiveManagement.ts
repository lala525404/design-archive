import type { CatalogEntry } from "./archiveCatalog";
import type { AssetType, DesignAsset, UserRole } from "../types";

export const registrationFields = {
  requestNo: "업무 요청번호",
  fileName: "파일명",
  filePath: "저장위치",
  tools: "사용한 툴",
  externalProof: "기타 리소스 출처·증빙",
} as const;
type RegistrationField = keyof typeof registrationFields;
type RegistrationRequirements = Partial<Record<AssetType, RegistrationField[]>>;
type DesignerRegistration = { requirements: RegistrationRequirements; filenamePattern?: string };

export const permissions = {
  view: "열람",
  upload: "등록",
  edit: "수정",
} as const;
export type AccessPolicy = {
  enabled: boolean;
  departments: string[];
  rights: Record<keyof typeof permissions, boolean>;
};
export type DemoAccess = Record<UserRole, AccessPolicy>;
export type DemoAccount = {
  id: string;
  name: string;
  role: Exclude<UserRole, "admin">;
  overrides?: AccessPolicy;
};

export function createManagementSettings() {
  return {
    registration: {} as RegistrationRequirements,
    designerRegistration: {} as Partial<Record<string, DesignerRegistration>>,
    demoAccounts: [
      { id: "demo-designer", name: "샘플 디자이너", role: "designer" },
      { id: "demo-planner", name: "샘플 기획자", role: "user" },
    ] as DemoAccount[],
    filenamePattern: "",
    reminderDays: 30,
    reminderRecipient: "",
    restrictExpired: true,
    retentionDays: 30,
    storageLimitGB: 0,
    storageWarningPercent: 80,
    expectedPath: "",
    access: {
      admin: { enabled: true, departments: [], rights: { view: true, upload: true, edit: true } },
      designer: { enabled: true, departments: [], rights: { view: true, upload: true, edit: true } },
      user: { enabled: true, departments: [], rights: { view: true, upload: false, edit: false } },
    } satisfies DemoAccess as DemoAccess,
  };
}
export type ManagementSettings = ReturnType<typeof createManagementSettings>;

export function accountAccess(settings: ManagementSettings, role: UserRole, account?: DemoAccount) {
  return account?.overrides ?? settings.access[account?.role ?? role];
}

const designerAccountPrefix = "catalog-designer:";

export function managedDemoAccounts(settings: ManagementSettings, designers: CatalogEntry[]) {
  return [
    ...designers.filter(entry => entry.active).map((entry): DemoAccount => {
      const id = designerAccountPrefix + entry.id;
      const saved = settings.demoAccounts.find(account => account.id === id);
      return { id, role: "designer", ...saved, name: entry.label };
    }),
    ...settings.demoAccounts.filter(account => !account.id.startsWith(designerAccountPrefix)),
  ];
}

export function isDesignerDemoAccount(id: string) {
  return id.startsWith(designerAccountPrefix);
}

export function registrationPolicy(settings: ManagementSettings, type: AssetType, designerId = "") {
  const personal = Object.hasOwn(settings.designerRegistration, designerId) ? settings.designerRegistration[designerId] : undefined;
  const common = Object.hasOwn(settings.registration, type) ? settings.registration[type] : undefined;
  const personalFields = personal && Object.hasOwn(personal.requirements, type) ? personal.requirements[type] : undefined;
  return { fields: personalFields ?? common ?? [], filenamePattern: personal?.filenamePattern ?? settings.filenamePattern };
}

const koreaDate = (timestamp: number) => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
}).format(timestamp);

export function licenseReview(asset: DesignAsset, days: number, now = Date.now()) {
  if (asset.licenseStatus === "expired" || (asset.licenseExpiresOn && asset.licenseExpiresOn < koreaDate(now))) return "expired";
  if (asset.licenseStatus !== "verified") return "review";
  if (asset.licenseExpiresOn && asset.licenseExpiresOn <= koreaDate(now + days * 86400000)) return "soon";
  return null;
}

export function registrationIssues(asset: DesignAsset, settings: ManagementSettings) {
  const { fields, filenamePattern } = registrationPolicy(settings, asset.type, asset.designer);
  const missing = fields.filter(field => {
    if (field === "externalProof") return asset.resources?.includes("기타") &&
      (!asset.resourceEtc?.trim() || !asset.licenseProofs?.length);
    if (field === "tools") return !asset.tools.length;
    return !asset[field]?.trim();
  }).map(field => registrationFields[field] as string);
  if (filenamePattern && !asset.fileName.includes(filenamePattern)) {
    missing.push(`파일명에 ‘${filenamePattern}’ 포함`);
  }
  return missing;
}

export type AssetChange = { before?: DesignAsset; after?: DesignAsset };
export type AuditEntry = {
  id: string;
  at: number;
  actor: string;
  label: string;
  changes: AssetChange[];
  settings?: { before: string; after: string };
};

export function describeChange({ before, after }: AssetChange) {
  if (!before || !after) return before ? "휴지통으로 이동" : "등록 또는 복원";
  const fields = {
    title: "제목", service: "본부", designer: "디자이너", tools: "툴", project: "프로젝트",
    type: "유형", fileName: "파일명", filePath: "저장위치", fileSize: "용량", uploadDate: "등록일",
    licenseStatus: "라이선스 상태", licenseExpiresOn: "사용 기한", licenseOwner: "담당자",
    licenseEvidence: "증빙", licenseNote: "라이선스 메모", sourceUrls: "사용 URL",
    hashtags: "태그", summary: "설명", version: "버전",
  } as const;
  const display = (value: unknown) => Array.isArray(value) ? value.join(", ") || "—" : String(value ?? "—");
  return (Object.keys(fields) as (keyof typeof fields)[])
    .filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map(key => `${fields[key]} ${display(before[key])} → ${display(after[key])}`).join(" · ") || "등록 정보 변경";
}

export function canRestoreEntry(entry: AuditEntry, assets: DesignAsset[], audit: AuditEntry[], retentionDays: number) {
  const active = new Map(assets.map(asset => [asset.id, asset]));
  const available = Date.now() - entry.at < retentionDays * 86400000;
  return entry.changes.length > 0 && entry.changes.every(({ before, after }) => {
    if (!before) return false;
    const latest = audit.find(event => event.changes.some(change => (change.after ?? change.before)?.id === before.id));
    if (latest?.id !== entry.id) return false;
    return after ? active.get(before.id) === after : available && !active.has(before.id);
  });
}
