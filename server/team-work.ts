import { configuredEmailDelivery, emailAccounts } from "./email-accounts";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readDesignProject } from "../src/lib/designProject";
import { FONT_OPTIONS } from "../src/lib/fonts";

const MAX_BYTES = 3 * 1024 * 1024;
const SESSION_SECONDS = 8 * 60 * 60;
const COOKIE = "da_team";
const prefix = "design-archive:team:v1:";
const numberPattern = /^(교안|디자인)-\d{4}-\d{4,12}$/;
type User = { id: string; name: string; role: "planner" | "designer" | "developer" | "pending"; email?: string };
type Member = { id: string; name: string; role: Exclude<User["role"], "pending">; hash?: string; email?: string };
type Work = {
  number: string; kind: "course" | "design"; owner: string; assignee: string | null;
  notes: string; revision: number; snapshot: Record<string, unknown>;
};
type Command = (args: (string | number)[]) => Promise<unknown>;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const hex = (value: unknown) => typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
const shortText = (value: unknown, max: number) => typeof value === "string" && value.length <= max;

function validSnapshot(kind: Work["kind"], value: unknown): value is Work["snapshot"] {
  if (!record(value)) return false;
  if (kind === "design") {
    try { readDesignProject(JSON.stringify({ ...value, format: "design-archive", version: 1 })); }
    catch { return false; }
    return ["referenceId", "positive", "negative"].every(key => shortText(value[key], 10000));
  }
  const { slides, currentId, referenceIds, courseFont, courseFontWeight } = value;
  if (!Array.isArray(slides) || !slides.length || slides.length > 500 ||
      !FONT_OPTIONS.some(font => font.value === courseFont) ||
      !(courseFontWeight === null || (Number.isInteger(courseFontWeight) && Number(courseFontWeight) >= 100 && Number(courseFontWeight) <= 900)) ||
      !Array.isArray(referenceIds) || referenceIds.length > 3 || !referenceIds.every(id => shortText(id, 250)) ||
      !["paletteReferenceId", "instructions", "exclusions"].every(key => shortText(value[key], 10000))) return false;
  const ids = new Set();
  return slides.every(slide => {
    if (!record(slide) || !Number.isSafeInteger(slide.id) || ids.has(slide.id) ||
        !shortText(slide.title, 100000) || !shortText(slide.body, 200000) ||
        !["basic", "split", "reference"].includes(String(slide.layout)) ||
        (slide.variant !== undefined && !["cover", "contents", "section", "body", "table"].includes(String(slide.variant)))) return false;
    ids.add(slide.id);
    if (slide.table !== undefined && (!Array.isArray(slide.table) || slide.table.length > 100 || !slide.table.every(row => Array.isArray(row) && row.length <= 100 && row.every(cell => shortText(cell, 10000))))) return false;
    for (const field of ["tableHeaderColor", "tableBodyColor"]) if (slide[field] !== undefined && !hex(slide[field])) return false;
    for (const field of ["tableHeaderOpacity", "tableBodyOpacity"]) {
      const opacity = slide[field];
      if (opacity !== undefined && (typeof opacity !== "number" || !(opacity >= 0 && opacity <= 1))) return false;
    }
    return true;
  }) && ids.has(currentId);
}

const compareAndSave = `
  local current = redis.call('GET', KEYS[1])
  if not current or cjson.decode(current).revision ~= tonumber(ARGV[1]) then return 0 end
  if ARGV[3] == '1' then redis.call('SET', KEYS[2], ARGV[2]) end
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
`;

export function createTeamHandler(members: Member[], command: Command, deliver?: Parameters<typeof emailAccounts>[1]) {
  const accounts = emailAccounts(command, deliver);
  const resolveUser = async (sessionValue: unknown): Promise<User | null> => {
    const emailUser = await accounts.sessionUser(sessionValue);
    if (!emailUser) return members.find(member => member.id === sessionValue && member.hash) ?? null;
    const approved = members.find(member => member.email === emailUser.email);
    return { id: approved?.id ?? emailUser.email, name: emailUser.name, role: approved?.role ?? "pending", email: emailUser.email };
  };

  return async (request: Request): Promise<Response> => {
    const reply = (status: number, body: object, cookie?: string) => Response.json(body, {
      status, headers: { "Cache-Control": "no-store", ...(cookie ? { "Set-Cookie": cookie } : {}) },
    });
    const cookie = (token: string, age: number) => `${COOKIE}=${token}; Path=/api/team-work; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
    const publicMember = ({id, name, role}: User) => ({id, name, role});
    const ownMember = (user: User) => ({ ...publicMember(user), email: user.email });
    try {
      const url = new URL(request.url);
      const session = (request.headers.get("cookie") ?? "").match(/(?:^|;\s*)da_team=([\w-]{43})(?:;|$)/)?.[1];
      const sessionKey = session ? prefix + "session:" + digest(session) : undefined;
      const userId = sessionKey ? await command(["GET", sessionKey]) : null;
      const user = await resolveUser(userId);
      if (request.method === "GET" && !url.searchParams.has("number")) {
        return reply(200, { user: user ? ownMember(user) : null, designers: user && user.role !== "pending" ? members.filter(member => member.role === "designer" && member.id !== user.id).map(publicMember) : [] });
      }
      if (request.method === "GET") {
        if (!user) return reply(401, { error: "팀 로그인 후 검색해 주세요." });
        if (user.role === "pending") return reply(403, { error: "팀 역할이 지정된 뒤 작업을 검색할 수 있어요." });
        const number = (url.searchParams.get("number") ?? "").trim();
        const raw = numberPattern.test(number) ? await command(["GET", prefix + "work:" + number]) : null;
        const work: Work | null = typeof raw === "string" ? JSON.parse(raw) : null;
        if (!work || (work.owner !== user.id && work.assignee !== user.id)) return reply(404, { error: "열 수 있는 작업을 찾지 못했어요." });
        return reply(200, { work });
      }
      if (request.method !== "POST") return reply(405, { error: "지원하지 않는 요청이에요." });
      if (request.headers.get("origin") !== url.origin || !request.headers.get("content-type")?.startsWith("application/json")) return reply(403, { error: "같은 사이트에서 다시 시도해 주세요." });
      if (Number(request.headers.get("content-length")) > MAX_BYTES) return reply(413, { error: "공용 저장은 3MB까지 가능해요." });
      const data = await request.text();
      if (Buffer.byteLength(data) > MAX_BYTES) return reply(413, { error: "공용 저장은 3MB까지 가능해요." });
      let body: unknown;
      try { body = JSON.parse(data); } catch { return reply(400, { error: "요청 내용을 확인해 주세요." }); }
      if (!record(body)) return reply(400, { error: "요청 내용을 확인해 주세요." });
      if (["register-code", "register", "reset-code", "reset"].includes(String(body.action))) {
        const result = await accounts.change(body);
        return reply(result.status, result.status === 200 ? { message: result.message } : { error: result.message });
      }
      if (body.action === "login") {
        let identity: string | null = null;
        if (typeof body.email === "string") identity = await accounts.authenticate(body);
        else {
          const id = typeof body.id === "string" ? body.id.trim() : "";
          const key = typeof body.key === "string" ? body.key.trim() : "";
          if (/^[a-zA-Z0-9_-]{1,64}$/.test(id) && /^[\w-]{43}$/.test(key)) {
            const hash = Buffer.from(digest(key), "hex");
            identity = members.find(candidate => candidate.id === id && candidate.hash &&
              timingSafeEqual(hash, Buffer.from(candidate.hash, "hex")))?.id ?? null;
          }
        }
        const member = await resolveUser(identity);
        if (!member) return reply(401, { error: "로그인 정보를 확인해 주세요. 여러 번 실패했다면 잠시 후 다시 시도해 주세요." });
        const token = randomBytes(32).toString("base64url");
        await command(["SET", prefix + "session:" + digest(token), identity!, "EX", SESSION_SECONDS]);
        if (sessionKey) await command(["DEL", sessionKey]);
        return reply(200, { user: ownMember(member), designers: member.role === "pending" ? [] :
          members.filter(candidate => candidate.role === "designer" && candidate.id !== member.id).map(publicMember) }, cookie(token, SESSION_SECONDS));
      }
      if (body.action === "logout") {
        if (sessionKey) await command(["DEL", sessionKey]);
        return reply(200, { user: null, designers: [] }, cookie("", 0));
      }
      if (!user) return reply(401, { error: "팀 로그인 후 다시 시도해 주세요." });
      if (user.role === "pending") return reply(403, { error: "팀 역할이 지정된 뒤 작업을 저장할 수 있어요." });
      const { action, kind, snapshot, number, revision, assignee } = body;
      if ((action !== "save" && action !== "assign") || (kind !== "course" && kind !== "design") || !validSnapshot(kind, snapshot)) return reply(400, { error: "저장할 편집본을 확인해 주세요." });
      if (action === "assign" && (!members.some(member => member.id === assignee && member.role === "designer" && member.id !== user.id) || typeof body.notes !== "string" || !body.notes.trim() || body.notes.length > 3000)) return reply(400, { error: "담당 디자이너와 요청 내용을 확인해 주세요." });
      if (number === undefined && action === "save") {
        const year = new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric" }).format();
        const label = kind === "course" ? "교안" : "디자인";
        const counter = await command(["INCR", prefix + "counter:" + label + ":" + year]);
        const work: Work = { number: `${label}-${year}-${String(counter).padStart(4, "0")}`, kind, owner: user.id, assignee: null, notes: "", revision: 1, snapshot };
        const created = await command(["SET", prefix + "work:" + work.number, JSON.stringify(work), "NX"]);
        if (created !== "OK") return reply(409, { error: "작업번호를 다시 발급해 주세요." });
        return reply(201, { work });
      }
      if (typeof number !== "string" || !numberPattern.test(number)) return reply(400, { error: "작업번호를 확인해 주세요." });
      const workKey = prefix + "work:" + number;
      const raw = await command(["GET", workKey]);
      const current: Work | null = typeof raw === "string" ? JSON.parse(raw) : null;
      if (!current || current.kind !== kind || (current.owner !== user.id && current.assignee !== user.id)) return reply(404, { error: "열 수 있는 작업을 찾지 못했어요." });
      if (current.revision !== revision) return reply(409, { error: "다른 편집본이 먼저 저장됐어요. 현재 편집본을 따로 보관한 뒤 작업번호로 다시 열어 주세요." });
      const allowed = action === "assign" ? current.owner === user.id && !current.assignee : (current.assignee ?? current.owner) === user.id;
      if (!allowed) return reply(403, { error: "현재 이 작업을 변경할 수 없어요." });
      const work: Work = { ...current, revision: current.revision + 1, snapshot };
      if (action === "assign") {
        work.assignee = String(assignee);
        work.notes = String(body.notes).trim();
      }
      const saved = await command(["EVAL", compareAndSave, 2, workKey, workKey + ":handoff", current.revision, JSON.stringify(work), action === "assign" ? "1" : "0"]);
      if (saved !== 1) return reply(409, { error: "다른 편집본이 먼저 저장됐어요. 작업번호로 최신 편집본을 확인해 주세요." });
      return reply(200, { work });
    } catch {
      return reply(503, { error: "팀 저장소에 연결할 수 없어요. 잠시 후 다시 시도해 주세요." });
    }
  };
}

export function configuredTeamHandler() {
  const { TEAM_REDIS_URL: url, TEAM_REDIS_TOKEN: token, TEAM_MEMBERS_JSON: encoded } = process.env;
  if (!url || !token || !url.startsWith("https://")) return;
  let members: Member[];
  try { members = JSON.parse(encoded ?? "[]"); } catch { return; }
  if (!Array.isArray(members) || !members.every(member => member &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(member.id) && typeof member.name === "string" &&
    ["planner", "designer", "developer"].includes(member.role) &&
    (member.hash === undefined || /^[\da-f]{64}$/.test(member.hash)) &&
    (member.email === undefined || (typeof member.email === "string" && /^[a-z0-9][a-z0-9._%+-]{0,63}@kggroup\.co\.kr$/.test(member.email)))) ||
    new Set(members.map(member => member.id)).size !== members.length ||
    [members.flatMap(member => member.hash ?? []), members.flatMap(member => member.email ?? [])].some(values => new Set(values).size !== values.length)) return;
  return createTeamHandler(members, async args => {
    const response = await fetch(url, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args), signal: AbortSignal.timeout(8000),
    });
    const json = await response.json();
    if (!response.ok || json.error) throw new Error("Team storage unavailable");
    return json.result;
  }, configuredEmailDelivery());
}
