import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, createUser, acceptInvite, login, setRole, setStatus, reinvite, userFromSession, listUsers, TeamError, type User } from "@/lib/users";
import { listActivity } from "@/lib/activity";
import { createPost, getPost, updatePost, approvePost, StaleVersionError, EvergreenError } from "@/lib/repo";

let db: Db;
let admin: User;
const T0 = new Date("2026-12-01T09:00:00.000Z");
const hours = (h: number) => new Date(T0.getTime() + h * 3600_000);
beforeEach(() => { db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193"); });

function person(name: string, role: User["role"]) {
  const { user, inviteCode } = createUser(db, { name, role }, admin, T0);
  return acceptInvite(db, inviteCode, "135790", T0) ?? user;
}
const media = () => { db.prepare("INSERT OR IGNORE INTO media(id,path,mime,created_at) VALUES('m1','media/m1.png','image/png','2026-12-01')").run(); return ["m1"]; };
const draft = (by: User) => createPost(db, { kind: "post", caption: "قهوتك اليوم ☕", scheduledAt: "2026-12-02T09:00:00.000Z", platforms: ["instagram"], mediaIds: media() }, by);

describe("team", () => {
  it("invite sets pin once and expires after 24h", () => {
    const a = createUser(db, { name: "Sara", role: "editor" }, admin, T0);
    expect(a.user.status).toBe("invited");
    expect(login(db, "Sara", "111111")).toBeNull();
    const u = acceptInvite(db, a.inviteCode, "111111", hours(23));
    expect(u.status).toBe("active");
    expect(() => acceptInvite(db, a.inviteCode, "222222", hours(23))).toThrow(TeamError); // single use
    const b = createUser(db, { name: "Omar", role: "viewer" }, admin, T0);
    expect(() => acceptInvite(db, b.inviteCode, "333333", hours(25))).toThrow(TeamError);
    expect(() => acceptInvite(db, reinvite(db, b.user.id, admin, T0), "12", T0)).toThrow(TeamError); // PIN must be 4-8 digits
  });

  it("login by name and pin", () => {
    person("Sara", "editor");
    expect(login(db, "sara", "135790")?.name).toBe("Sara"); // name is case-insensitive
    expect(login(db, "Sara", "000000")).toBeNull();
    expect(login(db, "Nobody", "135790")).toBeNull();
    expect(() => createUser(db, { name: "SARA", role: "viewer" }, admin, T0)).toThrow(TeamError); // names are unique
  });

  it("disabled user's session is rejected", () => {
    const sara = person("Sara", "editor");
    const session = { userId: sara.id, epoch: sara.epoch };
    expect(userFromSession(db, session)?.id).toBe(sara.id);
    setStatus(db, sara.id, "disabled", admin);
    expect(userFromSession(db, session)).toBeNull();
    expect(login(db, "Sara", "135790")).toBeNull();
    setStatus(db, sara.id, "active", admin);
    expect(userFromSession(db, session)).toBeNull(); // old devices stay signed out
  });

  it("new PIN signs out old sessions", () => {
    const sara = person("Sara", "editor");
    const old = { userId: sara.id, epoch: sara.epoch };
    const fresh = acceptInvite(db, reinvite(db, sara.id, admin, T0), "999999", T0);
    expect(userFromSession(db, old)).toBeNull();
    expect(userFromSession(db, { userId: fresh.id, epoch: fresh.epoch })?.id).toBe(sara.id);
  });

  it("viewer cannot approve, editor cannot manage team", () => {
    const viewer = person("Viewer", "viewer"), editor = person("Editor", "editor");
    const p = draft(editor);
    expect(() => approvePost(db, p.id, p.version, viewer)).toThrow(TeamError);
    expect(() => draft(viewer)).toThrow(TeamError);
    expect(() => createUser(db, { name: "X", role: "viewer" }, editor, T0)).toThrow(TeamError);
    expect(() => setRole(db, viewer.id, "admin", editor)).toThrow(TeamError);
  });

  it("last admin cannot be removed or demoted", () => {
    expect(() => setRole(db, admin.id, "editor", admin)).toThrow(/admin/i);
    expect(() => setStatus(db, admin.id, "disabled", admin)).toThrow(/admin/i);
    const second = person("Second", "admin");
    setStatus(db, admin.id, "disabled", second); // fine once another admin exists
    expect(listUsers(db).find((u) => u.id === admin.id)?.status).toBe("disabled");
  });

  it("approve records approved_by and an activity row", () => {
    const editor = person("Editor", "editor");
    const p = draft(editor);
    const approved = approvePost(db, p.id, p.version, admin);
    expect(approved).toMatchObject({ status: "scheduled", createdBy: editor.id, approvedBy: admin.id, version: p.version + 1 });
    const log = listActivity(db, { limit: 10 });
    expect(log[0]).toMatchObject({ action: "post.approve", userName: "Owner", subjectId: p.id });
    expect(log.some((a) => a.action === "post.create" && a.userName === "Editor")).toBe(true);
  });

  it("approve is blocked while the caption has a price", () => {
    const p = createPost(db, { kind: "post", caption: "بـ119 ريال", scheduledAt: "2026-12-02T09:00:00.000Z", platforms: ["x"], mediaIds: [] }, admin);
    expect(() => approvePost(db, p.id, p.version, admin)).toThrow(EvergreenError);
    expect(getPost(db, p.id)!.status).toBe("draft");
  });

  it("stale version update is refused with editor name", () => {
    const sara = person("Sara", "editor");
    const p = draft(admin);
    updatePost(db, p.id, { caption: "نسخة سارة" }, p.version, sara);
    try { updatePost(db, p.id, { caption: "نسختي" }, p.version, admin); throw new Error("no throw"); }
    catch (e) { expect(e).toBeInstanceOf(StaleVersionError); expect((e as StaleVersionError).byName).toBe("Sara"); }
    expect(getPost(db, p.id)).toMatchObject({ caption: "نسخة سارة", updatedBy: sara.id });
  });

  it("add-admin recovery resets an existing person's PIN and makes them admin", () => {
    const sara = person("Sara", "viewer");
    setStatus(db, sara.id, "disabled", admin);
    createAdmin(db, "sara", "777777");
    expect(login(db, "Sara", "777777")).toMatchObject({ role: "admin", status: "active" });
  });
});
