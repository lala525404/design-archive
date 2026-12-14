import React, { createContext, useContext, useState, type ReactNode } from "react";
import { UserRound } from "lucide-react";

const groups = [
  { title: "소속·업무", fields: [
    { key: "department", label: "부서" },
    { key: "rank", label: "직급" },
    { key: "position", label: "직책" },
    { key: "employeeNumber", label: "사번" },
    { key: "messengerCode", label: "메신저 코드" },
    { key: "departmentPath", label: "부서 경로" },
    { key: "duties", label: "담당 업무" },
  ] },
  { title: "연락처", fields: [
    { key: "officePhone", label: "회사 전화", type: "tel" },
    { key: "mobile", label: "휴대전화", type: "tel" },
    { key: "fax", label: "팩스", type: "tel" },
    { key: "birthday", label: "생일 (월·일)" },
  ] },
] as const;
type Field = typeof groups[number]["fields"][number]["key"] | "name" | "photo";
type Profile = Partial<Record<Field, string>>;
type Identity = { id: string; name: string; email?: string };
const photoType = /^data:image\/(png|jpeg|webp);base64,/;
const maxPhotoBytes = 1024 * 1024;

function readProfile(storage: Storage, key: string): Profile {
  const value = JSON.parse(storage.getItem(key) ?? "null");
  if (!value || typeof value !== "object") return {};
  const profile: Profile = {};
  const fields = groups.flatMap(group => group.fields.map(field => field.key));
  for (const field of ["name", ...fields] as const) {
    if (typeof value[field] === "string") profile[field] = value[field].slice(0, 120);
  }
  if (typeof value.photo === "string" && photoType.test(value.photo)) profile.photo = value.photo;
  return profile;
}

const ProfileContext = createContext<{
  identity: Identity | null;
  profile: Profile;
  demo: boolean;
  save: (profile: Profile) => void;
}>({ identity: null, profile: {}, demo: false, save: () => {} });

export function useAccountProfile() {
  return useContext(ProfileContext);
}

export function AccountProfileProvider({ identity, demo, children }: {
  identity: Identity | null; demo: boolean; children: ReactNode;
}) {
  const storageKey = identity ? `design-archive:profile:${demo ? "demo" : `member:${identity.id}`}` : "";
  const storage = () => demo ? window.sessionStorage : window.localStorage;
  const load = () => {
    if (storageKey) {
      try { return readProfile(storage(), storageKey); } catch { return {}; }
    }
    return {};
  };
  const [stored, setStored] = useState(() => ({ key: storageKey, profile: load() }));
  const profile = stored.key === storageKey ? stored.profile : load();
  if (stored.key !== storageKey) setStored({ key: storageKey, profile });
  const save = (next: Profile) => {
    if (!storageKey) return;
    storage().setItem(storageKey, JSON.stringify(next));
    setStored({ key: storageKey, profile: next });
  };
  return <ProfileContext.Provider value={{ identity, profile, demo, save }}>{children}</ProfileContext.Provider>;
}

export function ProfileAvatar({ photo }: { photo?: string }) {
  return <span className="profile-avatar" aria-hidden="true">
    {photo ? <img src={photo} alt=""/> : <UserRound size={18}/>}
  </span>;
}

export function ProfileSettings({ onBack }: { onBack: () => void }) {
  const { identity, profile, demo, save } = useAccountProfile();
  const [draft, setDraft] = useState(profile);
  const [message, setMessage] = useState("");
  const [readingPhoto, setReadingPhoto] = useState(false);
  if (!identity) return null;

  const edit = (field: Field, value: string) => {
    setDraft(current => ({ ...current, [field]: value }));
    setMessage("");
  };
  const uploadPhoto = async (file: File) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > maxPhotoBytes) {
      setMessage("1MB 이하의 JPG, PNG, WebP 사진을 선택해 주세요.");
      return;
    }
    setReadingPhoto(true);
    try {
      await createImageBitmap(file).then(bitmap => bitmap.close());
      const photo = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      edit("photo", photo);
    } catch {
      setMessage("사진을 열 수 없어요. 다른 파일을 선택해 주세요.");
    } finally {
      setReadingPhoto(false);
    }
  };

  return <form className="account-profile-form" onSubmit={event => {
    event.preventDefault();
    if (readingPhoto) return;
    const next = { ...draft, name: draft.name?.trim() };
    try {
      save(next);
      setDraft(next);
      setMessage("프로필을 저장했어요.");
    } catch {
      setMessage("이 브라우저에 프로필을 저장할 수 없어요. 저장 공간을 확인해 주세요.");
    }
  }}>
    <fieldset>
      <legend>기본 정보</legend>
      <div className="account-profile-grid">
        <div className="account-profile-photo">
          <ProfileAvatar photo={draft.photo}/>
          <label>프로필 사진<input type="file" accept="image/png,image/jpeg,image/webp" disabled={readingPhoto}
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void uploadPhoto(file);
            }}/></label>
          {draft.photo && <button type="button" className="btn" disabled={readingPhoto} onClick={() => edit("photo", "")}>사진 삭제</button>}
        </div>
        <label>표시 이름<input value={draft.name ?? identity.name} maxLength={60} onChange={event => edit("name", event.target.value)}/></label>
        {identity.email && <label>사내 이메일<input value={identity.email} readOnly/></label>}
        {!demo && !identity.email && <label>계정 아이디<input value={identity.id} readOnly/></label>}
      </div>
    </fieldset>
    {groups.map(group => <fieldset key={group.title}>
      <legend>{group.title}</legend>
      <div className="account-profile-grid">
        {group.fields.map(field => <label key={field.key}>{field.label}
          <input type={"type" in field ? field.type : "text"} maxLength={120}
            placeholder={field.key === "birthday" ? "MM.DD" : undefined}
            value={draft[field.key] ?? ""} onChange={event => edit(field.key, event.target.value)}/>
        </label>)}
      </div>
    </fieldset>)}
    <div className="account-profile-actions">
      <button type="submit" className="btn btn-primary" disabled={readingPhoto}>변경사항 저장</button>
      <button type="button" className="btn" onClick={onBack}>닫기</button>
      <span role="status">{message}</span>
    </div>
  </form>;
}
