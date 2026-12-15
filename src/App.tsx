import { accountAccess, canRestoreEntry, createManagementSettings, licenseReview, managedDemoAccounts, type AssetChange, type AuditEntry, type ManagementSettings } from "./lib/archiveManagement";
import { addArchiveType, ArchiveCatalogContext, createArchiveCatalog } from "./lib/archiveCatalog";
import { AdminSettingsView } from "./views/AdminSettingsView";
import { AdminAssetsView } from "./views/AdminAssetsView";
import { AdminView } from "./views/AdminView";
import { TeamAccountActions, TeamAccountProvider, TeamWorkNavigation, TeamWorkPanel, useArchiveAccess, type Work } from "./components/TeamWorkPanel";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { DesignAsset, UserRole, SandollFontItem } from "./types";
import { INITIAL_ASSETS, INITIAL_SAN_DOLL_FONTS } from "./data/sampleAssets";
import { LandingView } from "./views/LandingView";
import { SearchView } from "./views/SearchView";
import { DetailView } from "./views/DetailView";
import { UploadView, UploadResult } from "./views/UploadView";

import { PromptStudioView } from "./views/PromptStudioView";
import { SAMPLE_PAGE_COUNT, SampleJob, sampleProgressAt, showSampleJobIndicator } from "./views/CourseStudioView";
import { LicenseManagementView } from "./views/LicenseManagementView";
import { NamingRuleView } from "./views/NamingRuleView";
import { ProjectView } from "./views/ProjectView";
import { FolderView, folderPathOf } from "./views/FolderView";
import { JournalView } from "./views/JournalView";
import { GuideView, GuideRole } from "./views/GuideView";
import { INITIAL_POSTS } from "./data/journalPosts";
import { JournalPost } from "./types";
import { projectKey } from "./lib/projects";
import { NavigationDrawer } from "./components/NavigationDrawer";
import { BottomNav } from "./components/BottomNav";
import { ProfileSettings } from "./components/AccountProfile";
import { Modal, Header, PageTitle, type AppView } from "./components/Chrome";
import { CheckCircle2, AlertCircle } from "lucide-react";

type View = AppView;
const VIEWS: View[] = ["landing", "search", "browse", "journal", "guide", "detail", "project", "upload", "prompt", "license", "naming", "admin", "admin-assets", "admin-settings", "profile"];
const isAdminView = (view: View) => view === "admin" || view === "admin-assets" || view === "admin-settings";

/** 화면 위치를 주소(#)에 담는다 → 브라우저 뒤로/앞으로, 새로고침, 링크 공유가 된다 */
interface Route {
  view: View;
  q?: string;
  id?: string;
  key?: string;
  folder?: string;
  revise?: string;
  /** 폴더 화면 경로: 서비스/연도/프로젝트 폴더 */
  path?: string;
  /** 가이드 역할 */
  role?: string;
}

function routeToHash(r: Route) {
  const params = new URLSearchParams();
  if (r.q) params.set("q", r.q);
  if (r.id) params.set("id", r.id);
  if (r.key) params.set("key", r.key);
  if (r.folder) params.set("folder", r.folder);
  if (r.revise) params.set("revise", r.revise);
  if (r.path) params.set("path", r.path);
  if (r.role) params.set("role", r.role);
  const qs = params.toString();
  return r.view === "landing" && !qs ? "#/" : `#/${r.view}${qs ? `?${qs}` : ""}`;
}

function hashToRoute(hash: string): Route {
  const [path, qs = ""] = hash.replace(/^#\/?/, "").split("?");
  const view = (VIEWS.includes(path as View) ? path : "landing") as View;
  const p = new URLSearchParams(qs);
  return {
    view,
    q: p.get("q") ?? undefined,
    id: p.get("id") ?? undefined,
    key: p.get("key") ?? undefined,
    folder: p.get("folder") ?? undefined,
    revise: p.get("revise") ?? undefined,
    path: p.get("path") ?? undefined,
    role: p.get("role") ?? undefined,
  };
}

export default function App() {
  return <TeamAccountProvider><ArchiveApp/></TeamAccountProvider>;
}

function ArchiveApp() {
  const { user, demo } = useArchiveAccess();
  const signedIn = !!user || demo;
  const initial = useRef(hashToRoute(window.location.hash)).current;
  const [requestedView, setViewState] = useState<View>(initial.view);
  const [selectedProjectKey, setSelectedProjectKey] = useState(initial.key ?? "");
  // 업로드 화면을 어떤 목적으로 열었는지 (프로젝트에 파일 추가 / 특정 파일 수정본)
  const [uploadPreset, setUploadPreset] = useState<{ folder?: string; reviseId?: string }>({
    folder: initial.folder,
    reviseId: initial.revise,
  });

  // Application state
  const [archive, setArchive] = useState({ assets: INITIAL_ASSETS, audit: [] as AuditEntry[] });
  const [management, setManagement] = useState(createManagementSettings);
  const [settingsPanel, setSettingsPanel] = useState(initial.role === "licenses" ? "licenses" : "catalog");
  const { assets: storedAssets, audit } = archive;
  const [catalog, setCatalog] = useState(createArchiveCatalog);
  const [fonts, setFonts] = useState<SandollFontItem[]>(INITIAL_SAN_DOLL_FONTS);
  const [sampleRole, setUserRole] = useState<UserRole>("designer");
  const userRole: UserRole = demo || !user ? sampleRole : user.role === "designer" ? "designer" : "user";
  const [previewAccountId, setPreviewAccountId] = useState("");
  const demoAccounts = demo ? managedDemoAccounts(management, catalog.designers) : [];
  const previewAccount = demoAccounts.find(account => account.id === previewAccountId);
  const canOpenAdmin = demo && userRole === "admin" && !previewAccount;
  const access = demo ? accountAccess(management, userRole, previewAccount) : null;
  const canUpload = access ? access.enabled && access.rights.view && access.rights.upload : userRole !== "user";
  const canEdit = access ? access.enabled && access.rights.view && access.rights.edit : userRole !== "user";
  const canReadDepartment = (id: string) => !access || !access.departments.length || access.departments.includes(id);
  const assets = !access ? storedAssets : storedAssets.filter(asset => access.enabled && access.rights.view && canReadDepartment(asset.service));
  const canReuse = (asset: DesignAsset) => !management.restrictExpired || licenseReview(asset, management.reminderDays) !== "expired";
  const reusableAssets = assets.filter(canReuse);
  const view = signedIn && (!isAdminView(requestedView) || canOpenAdmin) && (requestedView !== "upload" || (canUpload && (!uploadPreset.reviseId || canEdit)))
    ? requestedView : "landing";
  const [searchQuery, setSearchQuery] = useState(initial.q ?? "");
  const toRole = (r?: string): GuideRole =>
    r === "planner" || r === "admin" ? r : "uploader";
  const [guideRole, setGuideRole] = useState<GuideRole>(toRole(initial.role));
  const [posts, setPosts] = useState<JournalPost[]>(INITIAL_POSTS);
  const [postId, setPostId] = useState<string | undefined>(initial.view === "journal" ? initial.id : undefined);
  const [folderPath, setFolderPath] = useState<string[]>(
    initial.path ? initial.path.split("/").filter(Boolean) : [],
  );
  const [selectedAssetId, setSelectedAssetId] = useState<string>(initial.id ?? "asset-1");
  const [promptAsset, setPromptAsset] = useState<DesignAsset>(
    INITIAL_ASSETS[0],
  );
  const [openDesignRequest, setOpenDesignRequest] = useState(0);
  const [openCourseRequest, setOpenCourseRequest] = useState(0);
  const [openTeamWorkRequest, setOpenTeamWorkRequest] = useState(0);
  const [incomingWork, setIncomingWork] = useState<Work | null>(null);
  const [openToolDesignRequest, setOpenToolDesignRequest] = useState(0);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const sessionKey = user?.id ?? (demo ? "demo" : "guest");
  const [usingDemo, setUsingDemo] = useState(sessionKey);
  if (usingDemo !== sessionKey) {
    setUsingDemo(sessionKey);
    setArchive({ assets: INITIAL_ASSETS, audit: [] });
    setManagement(createManagementSettings());
    setCatalog(createArchiveCatalog());
    setFonts(INITIAL_SAN_DOLL_FONTS);
    setPosts(INITIAL_POSTS);
    setPromptAsset(INITIAL_ASSETS[0]);
    setIncomingWork(null);
    setUserRole("designer");
    setPreviewAccountId("");
  }
  const pending = useRef<Route | "menu" | "design" | null>(null);
  const openTeamWork = () => {
    pending.current = null;
    setOpenTeamWorkRequest(value => value + 1);
  };
  const openMenu = () => {
    if (signedIn) setIsDrawerOpen(true);
    else { openTeamWork(); pending.current = "menu"; }
  };
  useEffect(() => {
    if (signedIn) return;
    setIsDrawerOpen(false);
    setShowUploads(false);
    setIncomingWork(null);
  }, [signedIn]);
  const [sampleJob, setSampleJob] = useState<SampleJob>({ status: "idle", startedAt: 0, progress: 0 });
  const [sampleCourseVisible, setSampleCourseVisible] = useState(false);
  const courseVisibleRef = useRef(false);
  const [sampleNotice, setSampleNotice] = useState(false);
  const [openJobRequest, setOpenJobRequest] = useState(0);
  const onCourseVisibilityChange = useCallback((visible: boolean) => {
    courseVisibleRef.current = visible;
    setSampleCourseVisible(visible);
    if (visible) setSampleNotice(false);
  }, []);
  const startSampleJob = () => {
    setSampleNotice(false);
    setSampleJob({ status: "running", startedAt: Date.now(), progress: 0 });
  };
  useEffect(() => {
    if (sampleJob.status !== "running") return;
    const startedAt = sampleJob.startedAt;
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const progress = sampleProgressAt(elapsed);
      if (elapsed >= 8000) {
        window.clearInterval(timer);
        setSampleJob({ status: "complete", startedAt, progress: SAMPLE_PAGE_COUNT });
        if (!courseVisibleRef.current) setSampleNotice(true);
      } else {
        setSampleJob(current => current.status === "running" && current.startedAt === startedAt ? { ...current, progress } : current);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [sampleJob.status, sampleJob.startedAt]);

  // ── 화면 이동 기록 ──
  // 기록마다 순번(idx)을 두고, 그 순번의 스크롤 위치를 기억해 뒤로 가면 되살린다
  const idxRef = useRef<number>(0);
  const scrolls = useRef(new Map<number, number>());
  const restoreTo = useRef<number | null>(null);

  const apply = (r: Route) => {
    setViewState(r.view);
    if (r.view === "search") setSearchQuery(r.q ?? "");
    if (r.view === "detail" && r.id) setSelectedAssetId(r.id);
    if (r.view === "project" && r.key) setSelectedProjectKey(r.key);
    if (r.view === "admin-settings") setSettingsPanel(r.role === "licenses" ? "licenses" : "catalog");
    if (r.view === "journal") setPostId(r.id);
    if (r.view === "guide") setGuideRole(toRole(r.role));
    if (r.view === "browse") setFolderPath(r.path ? r.path.split("/").filter(Boolean) : []);
    if (r.view === "upload") setUploadPreset({ folder: r.folder, reviseId: r.revise });
  };

  const navigate = (r: Route, replace = false) => {
    if (isAdminView(r.view) && !canOpenAdmin && signedIn) return;
    if (!signedIn && r.view !== "landing") {
      openTeamWork(); pending.current = r;
      return;
    }
    scrolls.current.set(idxRef.current, window.scrollY);
    if (!replace) idxRef.current += 1;
    const state = { idx: idxRef.current };
    if (replace) window.history.replaceState(state, "", routeToHash(r));
    else window.history.pushState(state, "", routeToHash(r));
    restoreTo.current = null;
    apply(r);
  };

  /** 화면 안의 '뒤로' 버튼: 앱 안에서 온 곳이 있으면 거기로, 없으면 fallback */
  const goBack = (fallback: Route) => {
    if (idxRef.current > 0) window.history.back();
    else navigate(fallback, true);
  };

  useEffect(() => {
    const st = window.history.state as { idx?: number } | null;
    idxRef.current = st?.idx ?? 0;
    if (st?.idx == null) window.history.replaceState({ idx: 0 }, "", routeToHash(initial));
    const onPop = (e: PopStateEvent) => {
      scrolls.current.set(idxRef.current, window.scrollY);
      const idx = (e.state as { idx?: number } | null)?.idx ?? 0;
      idxRef.current = idx;
      restoreTo.current = scrolls.current.get(idx) ?? 0;
      apply(hashToRoute(window.location.hash));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const y = restoreTo.current ?? 0;
    restoreTo.current = null;
    // 화면이 그려진 다음 위치를 맞춘다
    requestAnimationFrame(() => window.scrollTo(0, y));
  }, [view, selectedAssetId, selectedProjectKey, folderPath.join("/"), postId]);

  const setView = (v: View) => navigate({ view: v });
  const openSecondaryDesign = () => {
    if (!signedIn) {
      openTeamWork();
      pending.current = "design";
      return;
    }
    setOpenToolDesignRequest(value => value + 1);
    if (view !== "prompt") setView("prompt");
  };
  useEffect(() => {
    if (!signedIn || !pending.current) return;
    const next = pending.current;
    pending.current = null;
    if (next === "menu") return setIsDrawerOpen(true);
    if (next !== "design") {
      if (next.view === "upload" && !canUpload) return showToast("현재 계정에는 등록 권한이 없어요.");
      return navigate(next);
    }
    setOpenToolDesignRequest(value => value + 1);
    if (view !== "prompt") setView("prompt");
  }, [signedIn]);
  const openTeamWorkItem = (work: Work) => {
    if (!signedIn) return;
    setIncomingWork({ ...work });
    if (view !== "prompt") setView("prompt");
  };

  const openUpload = (preset: { folder?: string; reviseId?: string } = {}) => {
    if (signedIn && (!canUpload || (preset.reviseId && !canEdit))) return showToast("현재 계정에 등록 또는 수정 권한이 없어요.");
    navigate({ view: "upload", folder: preset.folder, revise: preset.reviseId });
  };

  // Toast feedback state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  // Navigators
  // 새로 검색하면 필터를 비운다 (뒤로 돌아올 때는 유지)
  const [searchSession, setSearchSession] = useState(0);
  const handleSearch = (q: string) => {
    setSearchSession((n) => n + 1);
    navigate({ view: "search", q });
  };

  const handleSelectProject = (key: string) => navigate({ view: "project", key });
  const openFolder = (path: string[]) => navigate({ view: "browse", path: path.join("/") });

  const handleSelectAsset = (id: string) => navigate({ view: "detail", id });

  // 검색어 입력은 기록을 쌓지 않고 주소만 바꾼다
  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    window.history.replaceState(window.history.state, "", routeToHash({ view: "search", q }));
  };

  const handleOpenPromptStudio = (asset: DesignAsset) => {
    if (!canReuse(asset)) { showToast("사용 기한이 지난 자산으로 2차 디자인을 만들 수 없어요."); return; }
    setPromptAsset(asset);
    setOpenDesignRequest(value => value + 1);
    setView("prompt");
  };

  const actor = user?.name ?? previewAccount?.name ?? (canOpenAdmin ? "샘플 관리자" : userRole === "designer" ? "샘플 디자이너" : "샘플 이용자");
  const auditEntry = (label: string) => ({ id: crypto.randomUUID(), at: Date.now(), actor, label });
  const modifyAssets = (label: string, updates: DesignAsset[], additions: DesignAsset[] = [], removed: string[] = []) => {
    const record = auditEntry(label);
    const byId = new Map(updates.map(asset => [asset.id, asset]));
    const removals = new Set(removed);
    setArchive(current => {
      const changes: AssetChange[] = additions.map(after => ({ after }));
      const remaining = current.assets.flatMap(before => {
        if (removals.has(before.id)) { changes.push({ before }); return []; }
        const after = byId.get(before.id);
        if (!after || JSON.stringify(before) === JSON.stringify(after)) return [before];
        changes.push({ before, after });
        return [after];
      });
      return { assets: [...additions, ...remaining], audit: demo && changes.length
        ? [{ ...record, changes }, ...current.audit] : current.audit };
    });
  };
  const recordSettings = (label: string, before: unknown, after: unknown) => {
    const data = { before: JSON.stringify(before, null, 2), after: JSON.stringify(after, null, 2) };
    if (data.before === data.after) return;
    const entry = { ...auditEntry(label), changes: [], settings: data };
    setArchive(current => ({ ...current, audit: [entry, ...current.audit] }));
  };
  const restoreAssets = (entry: AuditEntry) => {
    if (!canOpenAdmin) return;
    if (!canRestoreEntry(entry, storedAssets, audit, management.retentionDays)) {
      showToast("자산 상태가 바뀌었거나 복구 기간이 지났어요.");
      return;
    }
    modifyAssets("자산 복원", entry.changes.flatMap(change => change.before && change.after ? [change.before] : []),
      entry.changes.flatMap(change => change.before && !change.after ? [change.before] : []));
    showToast("자산을 복원했어요.");
  };

  const handleUploadSubmit = ({ added, updated, project }: UploadResult) => {
    if (!canUpload || (!canEdit && updated.length) || [...added, ...updated].some(asset => !canReadDepartment(asset.service))) {
      showToast("이 본부에 자산을 등록할 수 없어요.");
      return;
    }
    modifyAssets("자산 등록·버전 변경", updated, added.map(asset=>({...asset,createdBy:identityKey})));
    const total = added.length + updated.length;
    const versionText = updated.length ? ` (새 버전 ${updated.length}개)` : "";
    if (total === 1) {
      const one = added[0] ?? updated[0];
      navigate({ view: "detail", id: one.id }, true);
      showToast(`"${one.title}" ${one.version} 등록 완료 · 새로고침 시 초기화`);
    } else {
      const first = added[0] ?? updated[0];
      navigate({ view: "project", key: projectKey(first) }, true);
      showToast(`${project} 프로젝트 ${total}개 등록 완료 · 새로고침 시 초기화${versionText}`);
    }
  };

  const handleUpdateAssets = (list: DesignAsset[], message: string) => {
    if (!canEdit || list.some(asset => !assets.some(current => current.id === asset.id) || !canReadDepartment(asset.service))) return;
    modifyAssets("프로젝트 정보 수정", list);
    showToast(message);
  };

  const handleUpdateAsset = (updated: DesignAsset) => {
    if (!canEdit || !assets.some(asset => asset.id === updated.id) || !canReadDepartment(updated.service)) return;
    modifyAssets("자산 정보 수정", [updated]);
    showToast("수정 사항을 적용했어요. 새로고침하면 초기화돼요.");
  };

  const handleRoleChange = (role: UserRole) => {
    setIncomingWork(null); setPreviewAccountId("");
    setUserRole(role);
    const roleLabels = {
      user: "일반 사용자",
      designer: "디자이너",
      admin: "관리자",
    };
    showToast(`권한이 [${roleLabels[role]}] 모드로 전환되었습니다.`);
  };

  const currentSelectedAsset =
    assets.find((a) => a.id === selectedAssetId);

  const identityKey = user?.id ?? previewAccount?.id ?? "demo";
  const [showUploads,setShowUploads]=useState(false);
  const myUploads = assets.filter(a => a.createdBy ? a.createdBy === identityKey : !!previewAccount && "catalog-designer:"+a.designer === previewAccount.id);

  return (
    <ArchiveCatalogContext.Provider value={catalog}>
    <TeamWorkNavigation.Provider value={{ incoming: incomingWork, open: openTeamWorkItem, owner:identityKey }}>
    <TeamWorkPanel launchRequest={openTeamWorkRequest}/>
    <div
      className={`app-shell ${view === "landing" ? "is-landing" : ""} min-h-screen bg-white text-[#1d1d1f] font-sans antialiased`}
    >
      <a className="skip-link" href="#main-content">
        본문으로 이동
      </a>
      {view !== "landing" && (
      <Header
        view={view}
        onNavigate={(v) => (v === "upload" ? openUpload() : setView(v))}
        onOpenMenu={openMenu}
        accountActions={<TeamAccountActions onOpen={openTeamWork}/>}
        canUpload={canUpload}
      />
      )}
      <div id="main-content" tabIndex={-1} />
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed top-24 right-6 z-50 bg-[#191919] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-3 duration-200"
        >
          <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main View Switcher */}
      {view === "landing" && (
        <LandingView
          assets={signedIn ? assets : INITIAL_ASSETS}
          serviceLocked={!signedIn} deferToRouter
          onOpenSecondaryDesign={openSecondaryDesign}
          onSearch={handleSearch}
          onOpenMenu={openMenu}
          onSelectAsset={handleSelectAsset}
          onNavigateToLicense={() => setView("license")}
          onNavigate={(v) => (v === "upload" ? openUpload() : setView(v))}
          onSelectProject={handleSelectProject}
          onOpenTeamWork={openTeamWork}
          canUpload={canUpload}
        />
      )}

      {view === "project" && (
        <ProjectView
          projectKey={selectedProjectKey}
          assets={assets}
          onBack={() => goBack({ view: "search" })}
          onSelectAsset={handleSelectAsset}
          onAddFiles={(folder) => openUpload({ folder })}
          onReviseFile={(id, folder) => openUpload({ folder, reviseId: id })}
          onUpdateAssets={handleUpdateAssets}
          onOpenFolder={(a) => openFolder(folderPathOf(a))}
          canUpload={canUpload}
          canEdit={canEdit}
        />
      )}

      {/* 검색 화면은 계속 띄워 두고 숨기기만 한다 → 뒤로 오면 필터·보기 방식이 그대로 */}
      {signedIn && <div hidden={view !== "search"}>
        <SearchView
          key={searchSession}
          assets={assets}
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          onSelectAsset={handleSelectAsset}
          onOpenPromptStudio={handleOpenPromptStudio}
          onOpenMenu={openMenu}
          onNavigateHome={() => setView("landing")}
          onSelectProject={handleSelectProject}
        />
      </div>}

      {view === "guide" && (
        <GuideView
          role={guideRole}
          onRole={(r) => {
            setGuideRole(r);
            window.history.replaceState(window.history.state, "", routeToHash({ view: "guide", role: r }));
          }}
          onGo={(v) => (v === "upload" ? openUpload() : setView(v))}
          onSearch={handleSearch}
        />
      )}

      {view === "journal" && (
        <JournalView
          posts={posts}
          assets={assets}
          postId={postId}
          me={user?.name ?? previewAccount?.name ?? "샘플 이용자"}
          canWrite={canEdit}
          onOpen={(id) => navigate({ view: "journal", id })}
          onBack={() => goBack({ view: "journal" })}
          onSave={(post) => {
            const exists = posts.some((p) => p.id === post.id);
            setPosts(exists ? posts.map((p) => (p.id === post.id ? post : p)) : [post, ...posts]);
            navigate({ view: "journal", id: post.id }, true);
            showToast(exists ? "글을 수정했어요." : "저널에 글을 올렸어요.");
          }}
          onUpdate={(post) => setPosts(posts.map((p) => (p.id === post.id ? post : p)))}
          onDelete={(id) => {
            setPosts(posts.filter((p) => p.id !== id));
            navigate({ view: "journal" }, true);
            showToast("글을 삭제했어요.");
          }}
          onOpenProject={handleSelectProject}
        />
      )}

      {view === "browse" && (
        <FolderView
          assets={assets}
          path={folderPath}
          onOpen={openFolder}
          onSelectAsset={handleSelectAsset}
          onOpenProject={handleSelectProject}
          onAddFiles={(folder) => openUpload({ folder })}
          canUpload={canUpload}
        />
      )}

      {view === "detail" && !currentSelectedAsset && <main className="page-shell">
        <p role="status">이 자산을 열 수 없어요.</p>
        <button className="btn" onClick={() => goBack({ view: "search" })}>뒤로</button>
      </main>}
      {view === "detail" && currentSelectedAsset && (
        <DetailView
          key={currentSelectedAsset.id}
          asset={currentSelectedAsset}
          onBack={() => goBack({ view: "search" })}
          onSimilarSearch={handleSearch}
          onOpenPromptStudio={handleOpenPromptStudio}
          onUpdateAsset={handleUpdateAsset}
          onOpenMenu={openMenu}
          userRole={canEdit ? (userRole === "user" ? "designer" : userRole) : "user"}
          allAssets={assets}
          onSelectAsset={handleSelectAsset}
          onOpenProject={handleSelectProject}
          onOpenFolder={(a) => openFolder(folderPathOf(a))}
        />
      )}

      {view === "upload" && (
        <UploadView
          key={`${uploadPreset.folder ?? ""}|${uploadPreset.reviseId ?? ""}`}
          assets={assets}
          presetFolder={uploadPreset.folder}
          reviseAssetId={uploadPreset.reviseId}
          onBack={() => goBack({ view: "landing" })}
          canEdit={canEdit}
          management={demo ? management : undefined}
          preferredDesigner={user?.name ?? previewAccount?.name} allowedDepartments={access?.departments}
          onSubmit={handleUploadSubmit}
        />
      )}

      {signedIn && <div hidden={view !== "prompt"}>
        <PromptStudioView key={identityKey}
          initialAsset={reusableAssets.find(asset => asset.id === promptAsset.id)}
          allAssets={reusableAssets}
          onBack={() => goBack({ view: "landing" })}
          onOpenMenu={openMenu}
          sampleJob={sampleJob}
          onStartSample={startSampleJob}
          onResetSample={() => { setSampleNotice(false); setSampleJob({ status: "idle", startedAt: 0, progress: 0 }); }}
          visible={view === "prompt"}
          onCourseVisibilityChange={onCourseVisibilityChange}
          openJobRequest={openJobRequest}
          openDesignRequest={openDesignRequest}
          openCourseRequest={openCourseRequest}
          openToolDesignRequest={openToolDesignRequest}
        />
      </div>}

      {view === "license" && (
        <LicenseManagementView
          fonts={fonts}
          assets={assets}
          onBack={() => goBack({ view: "landing" })}
          onOpenMenu={openMenu}
          onSelectAsset={handleSelectAsset}
        />
      )}

      {view === "naming" && (
        <NamingRuleView
          onBack={() => goBack({ view: "landing" })}
          onOpenMenu={openMenu}
        />
      )}

      {canOpenAdmin && view === "admin" && <AdminView assets={assets} onBack={() => goBack({ view: "landing" })}
        onNavigate={setView} onSelectAsset={handleSelectAsset} reminderDays={management.reminderDays}
        onReview={() => navigate({ view: "admin-settings", role: "licenses" })}/>}

      {canOpenAdmin && <div hidden={view !== "admin-assets"}>
        <AdminAssetsView assets={assets} onBack={() => goBack({ view: "admin" })} onSelectAsset={handleSelectAsset}
          onBulkEdit={updates => {
            if (!canOpenAdmin) return;
            modifyAssets("자산 일괄 수정", updates);
            showToast(`${updates.length}개 자산을 수정했어요.`);
          }}
          onTrash={ids => {
            if (!canOpenAdmin) return;
            modifyAssets("휴지통 이동", [], [], ids);
            showToast(`${ids.length}개 자산을 휴지통으로 이동했어요.`);
          }}
          onEditAsset={updated => { if (canOpenAdmin) handleUpdateAsset(updated); }}
          onSettings={() => setView("admin-settings")}/>
      </div>}

      {canOpenAdmin && view === "admin-settings" && <AdminSettingsView key={settingsPanel} initialPanel={settingsPanel === "licenses" ? "licenses" : "catalog"}
        assets={assets} catalog={catalog} settings={management} audit={audit}
        onSettings={(value: ManagementSettings, label) => {
          if (!canOpenAdmin) return;
          recordSettings(label, management, value);
          setManagement(value);
          showToast("설정을 저장했어요.");
        }}
        onRestore={restoreAssets} onEditAsset={handleUpdateAsset}
        onPreviewAccount={id => {
          const account = demoAccounts.find(item => item.id === id);
          if (!canOpenAdmin || !account) return;
          setView("landing");
          setPreviewAccountId(id);
          setIncomingWork(null); setUserRole(account.role);
          showToast(`${account.name} 계정으로 미리 보는 중이에요.`);
        }}
        onAddType={name => {
          if (!canOpenAdmin) return null;
          const next = addArchiveType(catalog, name);
          if (!next) return null;
          recordSettings("작업 유형 추가", catalog, next);
          setCatalog(next);
          return next.types[next.types.length - 1].id;
        }}
        onChange={value => {
          if (!canOpenAdmin) return;
          recordSettings("등록·필터 목록 수정", catalog, value);
          setCatalog(value);
        }} onBack={() => goBack({ view: "admin" })}
        onOpenAssets={() => setView("admin-assets")}/>}

      {view === "profile" && <main className="page-shell account-profile-page">
        <PageTitle title="개인정보 설정" subtitle={demo ? "샘플 프로필은 현재 브라우저 탭에 저장돼요." : "프로필 변경사항은 이 브라우저에 저장돼요."}
          onBack={() => goBack({ view: "landing" })}/>
        <ProfileSettings onBack={() => goBack({ view: "landing" })}/>
      </main>}

      {signedIn && showUploads && <Modal label="내가 등록한 작업" onClose={()=>setShowUploads(false)}>
        <div className="handoff-heading"><h2>내가 등록한 작업 {myUploads.length}개</h2><button className="btn" onClick={()=>setShowUploads(false)}>닫기</button></div>
        {!myUploads.length && <p>현재 계정으로 등록한 작업이 없습니다.</p>}
        {myUploads.map(asset=><button key={asset.id} className="asset-file-link" onClick={()=>{setShowUploads(false);handleSelectAsset(asset.id)}}>
          <strong>{asset.project} · {asset.title}</strong><br/>{asset.fileName} · {asset.uploadDate} ↗
        </button>)}
        {canUpload && <button className="btn btn-primary" onClick={()=>{setShowUploads(false);openUpload()}}>자산 등록</button>}
      </Modal>}
      {/* Slide-out Navigation Drawer */}
      {signedIn && <NavigationDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        currentRole={userRole}
        canUpload={canUpload}
        previewName={previewAccount?.name}
        canOpenAdmin={canOpenAdmin}
        onRoleChange={handleRoleChange} sampleMode={demo}
        onNavigate={(newView) => (newView === "upload" ? openUpload() : setView(newView))}
        myUploadsCount={myUploads.length} onMyUploads={()=>setShowUploads(true)}
        onOpenTeamWork={openTeamWork}
        onOpenTool={(tool) => { if (tool === "course") setOpenCourseRequest(value => value + 1); else setOpenToolDesignRequest(value => value + 1); if (view !== "prompt") setView("prompt"); }}
      />}

      {/* Secondary Bottom Navigation Bar */}
      {signedIn && <BottomNav
        currentView={view}
        onNavigate={(newView) => (newView === "upload" ? openUpload() : setView(newView))}
        onOpenMenu={openMenu}
        userRole={canUpload ? "designer" : "user"}
      />}
      {signedIn && showSampleJobIndicator(sampleCourseVisible, sampleJob.status) && <div className="sample-job-floating">
        {sampleNotice && sampleJob.status === "complete" && <div className="sample-job-notice" role="status"><button type="button" className="sample-job-close" aria-label="샘플 알림 닫기" onClick={() => setSampleNotice(false)}>×</button><strong>샘플 교안이 준비됐어요</strong><span>미리 준비한 {SAMPLE_PAGE_COUNT}장 예시를 확인해 보세요.</span></div>}
        <button type="button" className="sample-job-link" onClick={() => { setSampleNotice(false); if (view !== "prompt") setView("prompt"); setOpenJobRequest(value => value + 1); }}>{sampleJob.status === "running" ? `샘플 체험 중 · ${sampleJob.progress}/${SAMPLE_PAGE_COUNT}` : "샘플 교안 확인하기"}</button>
      </div>}
    </div>
    </TeamWorkNavigation.Provider>
    </ArchiveCatalogContext.Provider>
  );
}


