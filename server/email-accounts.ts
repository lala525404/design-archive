import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const prefix = "design-archive:email:v1:";
const emailPattern = /^[a-z0-9][a-z0-9._%+-]{0,63}@kggroup\.co\.kr$/;
const tokenPattern = /^[\w-]{43}$/;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export type AccountCommand = (args: (string | number)[]) => Promise<unknown>;
type Account = { name: string; salt: string; passwordHash: string; revision: string };
type Deliver = (email: string, code: string, purpose: "register" | "reset") => Promise<void>;

const updateAccount = `
  if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
  local previous = redis.call('GET', KEYS[2])
  if (previous or '') ~= ARGV[2] then return 0 end
  redis.call('SET', KEYS[2], ARGV[3])
  redis.call('DEL', KEYS[1])
  return 1
`;
const rateLimit = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
  return count
`;

export function emailAccounts(command: AccountCommand, deliver?: Deliver) {
  const accountKey = (email: string) => prefix + "account:" + email;
  const load = async (email: string) => {
    const raw = await command(["GET", accountKey(email)]);
    return typeof raw === "string" ? { raw, account: JSON.parse(raw) as Account } : null;
  };
  const clean = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
  const matches = (email: string) => emailPattern.test(email);

  return {
    async sessionUser(value: unknown) {
      if (typeof value !== "string" || !value.startsWith("email-session:")) return null;
      const [, email, revision] = value.split(":");
      const stored = matches(email) ? await load(email) : null;
      return stored && stored.account.revision === revision ? { email, name: stored.account.name } : null;
    },
    async authenticate(body: Record<string, unknown>) {
      const email = clean(body.email);
      const password = typeof body.password === "string" ? body.password : "";
      if (!matches(email) || !password || password.length > 128) return null;
      const limit = await command(["EVAL", rateLimit, 1, prefix + "login:" + email, 600]);
      if (Number(limit) > 15) return null;
      const stored = await load(email);
      const calculated = (await derive(password, stored?.account.salt ?? "unauthenticated-login", 64)) as Buffer;
      if (!stored || !timingSafeEqual(calculated, Buffer.from(stored.account.passwordHash, "hex"))) return null;
      await command(["DEL", prefix + "login:" + email]);
      return `email-session:${email}:${stored.account.revision}`;
    },
    async change(body: Record<string, unknown>) {
      const action = body.action;
      const purpose = action === "register-code" || action === "register" ? "register" : "reset";
      const issue = action === "register-code" || action === "reset-code";
      const email = clean(body.email);
      if (!matches(email)) return { status: 400, message: "@kggroup.co.kr 사내 이메일을 입력해 주세요." };
      if (!deliver) return { status: 503, message: "회사 이메일 발송 설정이 필요해요." };
      const codeKey = prefix + purpose + ":" + email;
      const stored = await load(email);
      if (issue) {
        const message = "해당 주소에서 진행할 수 있으면 인증 메일을 보냈어요. 메일함을 확인해 주세요.";
        if ((purpose === "register" && stored) || (purpose === "reset" && !stored)) return { status: 200, message };
        const acquired = await command(["SET", prefix + "send:" + email, "1", "NX", "EX", 60]);
        if (acquired !== "OK") return { status: 429, message: "메일은 1분 후 다시 요청할 수 있어요." };
        if (Number(await command(["EVAL", rateLimit, 1, prefix + "send-limit", 60])) > 20) return { status: 429, message: "잠시 후 다시 시도해 주세요." };
        const code = randomBytes(32).toString("base64url");
        await command(["SET", codeKey, digest(code), "EX", 900]);
        try { await deliver(email, code, purpose); }
        catch {
          await command(["DEL", codeKey, prefix + "send:" + email]);
          return { status: 503, message: "메일 발송에 실패했어요. 다시 시도해 주세요." };
        }
        return { status: 200, message };
      }

      const code = typeof body.code === "string" ? body.code.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const name = purpose === "register" && typeof body.name === "string" ? body.name.trim() : stored?.account.name ?? "";
      if (!tokenPattern.test(code) || await command(["GET", codeKey]) !== digest(code) ||
          (purpose === "register" ? !!stored : !stored)) {
        return { status: 400, message: "인증 코드가 올바르지 않거나 만료됐어요." };
      }
      if (password.length < 12 || password.length > 128 || !name || name.length > 60) {
        return { status: 400, message: "이름과 12자 이상 128자 이하의 비밀번호를 입력해 주세요." };
      }
      const salt = randomBytes(16).toString("hex");
      const passwordHash = ((await derive(password, salt, 64)) as Buffer).toString("hex");
      const next: Account = { name, salt, passwordHash, revision: randomBytes(16).toString("hex") };
      const result = await command(["EVAL", updateAccount, 2, codeKey, accountKey(email), digest(code), stored?.raw ?? "", JSON.stringify(next)]);
      if (result !== 1) return { status: 409, message: "인증 코드가 이미 사용됐어요. 새 코드를 요청해 주세요." };
      return { status: 200, message: purpose === "register" ? "가입이 완료됐어요. 새 계정으로 로그인해 주세요." : "비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요." };
    },
  };
}

export function configuredEmailDelivery(): Deliver | undefined {
  const { TEAM_EMAIL_API_KEY: key, TEAM_EMAIL_FROM: from } = process.env;
  if (!key || !from) return;
  return async (to, code, purpose) => {
    const subject = purpose === "register" ? "아카이브 회원가입 인증" : "아카이브 비밀번호 재설정";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text: `아카이브 화면에 다음 인증 코드를 입력해 주세요. 코드는 15분 뒤 만료됩니다.\n\n${code}` }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Account mail delivery failed");
  };
}
