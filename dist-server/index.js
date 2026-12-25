import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
// src/changes.ts
var TABLES = [
	"people",
	"projects",
	"assignments",
	"duties",
	"groups",
	"settings"
];
/** Có người đã sửa đúng chỗ này trước. */
var ConflictError = class extends Error {};
function same(a, b) {
	if (a === b) return true;
	if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
	const x = a, y = b;
	const keys = Object.keys(x);
	return keys.length === Object.keys(y).length && keys.every((k) => Object.hasOwn(y, k) && same(x[k], y[k]));
}
var list = (db, table) => db[table];
/** Ghép thay đổi vào bản hiện tại theo từng trường. Hai người sửa hai trường khác nhau thì giữ cả hai. */
function merge(current, { before, after }) {
	if (same(current, after)) return current;
	if (!before) {
		if (current) throw new ConflictError();
		return after;
	}
	if (!current) throw new ConflictError();
	if (!after) {
		if (!same(current, before)) throw new ConflictError();
		return null;
	}
	const out = { ...current };
	for (const k of /* @__PURE__ */ new Set([...Object.keys(before), ...Object.keys(after)])) {
		if (same(before[k], after[k]) || same(current[k], after[k])) continue;
		if (!same(current[k], before[k])) throw new ConflictError();
		if (Object.hasOwn(after, k)) out[k] = after[k];
		else delete out[k];
	}
	return out;
}
function apply(db, changes) {
	const out = { ...db };
	for (const table of TABLES) {
		const mine = changes.filter((c) => c.table === table);
		if (!mine.length) continue;
		const items = new Map(list(db, table).map((x) => [x.id, x]));
		for (const c of mine) {
			const next = merge(items.get(c.id) ?? null, c);
			if (next) items.set(c.id, next);
			else items.delete(c.id);
		}
		out[table] = [...items.values()];
	}
	return out;
}
// src/access.ts
var ROLES = {
	admin: { name: "Quản trị" },
	dieuphoi: { name: "Điều phối" },
	nhanvien: { name: "Nhân viên" }
};
var canEdit = (u) => u.role === "admin" || u.role === "dieuphoi";
var leads = (u, p) => !!u.person && (p.tech === u.person || p.sales === u.person);
/** Bản Supabase kiểm tra lại đúng quy tắc này bằng RLS, xem supabase/migrations. `current` là bản đang lưu, không phải bản người gửi khai. */
function mayChange(u, c, current) {
	if (c.table === "settings") return u.role === "admin";
	if (canEdit(u)) return true;
	if (u.role !== "nhanvien" || c.table !== "projects" || !current || !c.before || !c.after || !leads(u, current)) return false;
	const { before, after } = c;
	return [
		"id",
		"tech",
		"sales",
		"helpers",
		"shared",
		"viewers"
	].every((k) => same(before[k], after[k]));
}
/** Cách tính của công ty đã dùng phần mềm từ trước khi có trang Cài đặt. Phải khớp với file SQL 20261225060000_cai_dat. */
var EARLIER = {
	id: "company",
	tech: "Kỹ thuật",
	sales: "Kinh doanh",
	max: 0,
	steps: [
		{
			key: "khaosat",
			name: "Khảo sát",
			range: true
		},
		{
			key: "mem",
			name: "Gửi BC",
			range: false
		},
		{
			key: "cung",
			name: "In BC",
			range: false
		}
	],
	office: 1,
	trip: 1,
	satOffice: .5,
	satTrip: .5,
	copies: false,
	audit: "",
	max: 6,
	trip: 1.1,
	satTrip: 1,
	copies: true,
	audit: "KTNL/KKKNK gần nhất"
};
function settingsError(s) {
	const text = (v, max) => typeof v === "string" && v.length <= max;
	const amount = (v) => typeof v === "number" && v >= 0 && v <= 10;
	if (!s || s.id !== "company" || !text(s.tech, 40) || !s.tech.trim() || !text(s.sales, 40) || !s.sales.trim()) return "Tên khối không hợp lệ.";
	if (!Number.isInteger(s.max) || s.max < 0 || s.max > 999) return "Số dự án tối đa không hợp lệ.";
	if (![
		s.office,
		s.trip,
		s.satOffice,
		s.satTrip
	].every(amount)) return "Số công phải từ 0 đến 10.";
	if (typeof s.copies !== "boolean" || !text(s.audit, 60)) return "Thông tin thêm không hợp lệ.";
	if (!Array.isArray(s.steps) || s.steps.length > 30 || new Set(s.steps.map((x) => x?.key)).size !== s.steps.length || !s.steps.every((x) => x && text(x.key, 60) && /^[^@]+$/.test(x.key) && text(x.name, 100) && x.name.trim() && typeof x.range === "boolean")) return "Mốc có sẵn không hợp lệ.";
	return "";
}
var STATUS = {
	auto: "Tự động theo mốc và lịch",
	sap: "Sắp làm",
	lam: "Đang làm",
	viet: "Đang viết báo cáo",
	duyet: "Chờ nghiệm thu",
	tamdung: "Tạm dừng",
	xong: "Hoàn thành"
};
/** Các loại mốc phần mềm hiểu được, theo thứ tự công việc. Dự án mới chỉ có sẵn các mốc `base`, còn lại là của dữ liệu đã nhập trước đây.
`range`: thường kéo dài nhiều ngày. `each`: mỗi sản phẩm bàn giao có riêng một mốc. `optional`: bỏ trống cũng không cản dự án hoàn thành. */
var KNOWN = [
	{
		kind: "kehoach",
		name: "Gửi kế hoạch",
		optional: true
	},
	{
		kind: "khaosat",
		name: "Khảo sát",
		base: true,
		range: true,
		optional: true
	},
	{
		kind: "solieu",
		name: "Nhận đủ số liệu",
		optional: true
	},
	{
		kind: "mem",
		name: "Gửi BC",
		base: true,
		each: true
	},
	{
		kind: "gopy",
		name: "Khách góp ý",
		range: true,
		each: true,
		optional: true
	},
	{
		kind: "cung",
		name: "In BC",
		base: true,
		each: true
	},
	{
		kind: "nop",
		name: "Nộp hồ sơ",
		each: true
	},
	{
		kind: "thamdinh",
		name: "Thẩm định",
		range: true,
		each: true
	},
	{
		kind: "nghiemthu",
		name: "Nghiệm thu"
	}
];
var newStep = (s, product = "") => ({
	key: product ? `${s.kind}@${product}` : s.kind,
	name: s.name,
	...product ? { product } : {},
	plan: "",
	done: ""
});
/** Ba mốc có sẵn của mọi dự án, các mốc khác thêm bằng tay. */
var defaultMilestones = () => KNOWN.filter((s) => s.base).map((s) => newStep(s));
var blankProject = () => ({
	id: "",
	code: "",
	company: "",
	type: "",
	status: "auto",
	tech: "",
	sales: "",
	helpers: [],
	signed: "",
	deadline: "",
	milestones: defaultMilestones(),
	products: [],
	industry: "",
	address: "",
	contact: "",
	phone: "",
	auditYear: "",
	auditBy: "",
	firstAudit: false,
	copies: 0,
	note: "",
	toe: 0,
	proposed: "",
	applied: "",
	shared: false,
	viewers: [],
	waiting: "",
	waitingSince: "",
	data: []
});
/** Khoảng thời gian thiếu ngày cuối, hoặc ngày cuối sớm hơn ngày đầu. */
var badRange = (m) => !!m.from && m.from > m.plan;
var PLACES = {
	CT: "Công tác",
	VP1: "Văn phòng 1",
	VP2: "Văn phòng 2",
	VP: "Văn phòng",
	NP: "Nghỉ phép"
};
var KINDS = {
	khaosat: {
		label: "Khảo sát",
		short: "KS",
		away: true,
		project: true
	},
	hientruong: {
		label: "Hiện trường",
		short: "HT",
		away: true,
		project: true
	},
	nghi: {
		label: "Nghỉ",
		short: "Nghỉ"
	},
	trong: {
		label: "Khoảng trống công tác",
		short: "Trống"
	},
	dichuyen: {
		label: "Di chuyển",
		short: "DC",
		away: true,
		project: true
	},
	baocao: {
		label: "Báo cáo",
		short: "BC",
		project: true
	},
	dihoc: {
		label: "Đi học",
		short: "Học",
		away: true
	}
};
function validate(input) {
	const db = input;
	if (!db || typeof db !== "object" || [
		"people",
		"projects",
		"assignments",
		"duties",
		"groups",
		"settings"
	].some((k) => !Array.isArray(db[k]))) return "Thiếu danh sách dữ liệu.";
	const TEXT = [
		"id",
		"code",
		"company",
		"type",
		"tech",
		"sales",
		"signed",
		"deadline",
		"industry",
		"address",
		"contact",
		"phone",
		"auditYear",
		"auditBy",
		"proposed",
		"applied",
		"note"
	];
	const str = (v) => typeof v === "string";
	const day = (v) => str(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
	const optDay = (v) => v === void 0 || v === "" || day(v);
	const ids = (v) => Array.isArray(v) && v.every(str);
	const people = new Set(db.people.map((p) => p && p.id));
	const projects = new Set(db.projects.map((p) => p && p.id));
	if (!db.people.every((p) => p && str(p.id) && str(p.name) && str(p.short) && typeof p.active === "boolean" && ["KT", "KD"].includes(p.dept))) return "Danh sách nhân sự không hợp lệ.";
	if (!db.projects.every((p) => p && typeof p.toe === "number" && TEXT.every((k) => str(p[k])) && Object.hasOwn(STATUS, p.status) && optDay(p.signed) && optDay(p.deadline) && typeof p.shared === "boolean" && ids(p.viewers) && ids(p.helpers) && typeof p.firstAudit === "boolean" && Number.isInteger(p.copies) && p.copies >= 0 && /^(\d{4})?$/.test(p.auditYear) && Array.isArray(p.milestones) && new Set(p.milestones.map((m) => m?.key)).size === p.milestones.length && p.milestones.every((m) => m && str(m.key) && str(m.name) && optDay(m.plan) && optDay(m.done) && optDay(m.from) && !badRange(m)) && Array.isArray(p.products) && new Set(p.products.map((x) => x?.id)).size === p.products.length && p.products.every((x) => x && str(x.id) && x.id && str(x.name) && optDay(x.deadline) && Number.isInteger(x.copies) && x.copies >= 0) && [
		"",
		"khach",
		"coquan"
	].includes(p.waiting) && optDay(p.waitingSince) && Array.isArray(p.data) && p.data.every((x) => x && str(x.name) && [
		"thieu",
		"co",
		"khong"
	].includes(x.state)) && p.milestones.every((m) => m.product === void 0 || p.products.some((x) => x.id === m.product)) && [p.tech, p.sales].every((x) => !x || people.has(x)))) return "Danh sách dự án không hợp lệ.";
	if (!db.assignments.every((a) => a && str(a.id) && str(a.project) && day(a.date) && Object.hasOwn(KINDS, a.kind) && people.has(a.person) && (!a.project || projects.has(a.project)))) return "Lịch phân công không hợp lệ.";
	if (!db.duties.every((d) => d && str(d.id) && day(d.date) && people.has(d.person) && Object.hasOwn(PLACES, d.place) && ["S", "C"].includes(d.shift))) return "Bảng chấm công không hợp lệ.";
	if (db.settings.length > 1 || db.settings.some(settingsError)) return "Cài đặt không hợp lệ.";
	if (!db.groups.every((g) => g && str(g.id) && str(g.name) && ids(g.members))) return "Danh sách nhóm không hợp lệ.";
	return "";
}
// src/migrate.ts
var { shared, viewers, helpers, phone, auditYear, auditBy, firstAudit, copies, products, waiting, waitingSince, data } = blankProject();
/** Điền các trường thêm về sau mà dữ liệu cũ chưa có. Chưa có quyền xem thì coi là chưa cho ai xem thêm. */
var upgrade = (p) => ({
	shared,
	viewers,
	helpers,
	phone,
	auditYear,
	auditBy,
	firstAudit,
	copies,
	products,
	waiting,
	waitingSince,
	data,
	...p
});
// server/database.ts
var SESSION_DAYS = 30;
var InvalidError = class extends Error {};
var account = (r) => ({
	id: String(r.id),
	username: String(r.username),
	name: String(r.name),
	role: r.role,
	person: String(r.person),
	mustChange: r.must_change === 1,
	active: r.active === 1
});
var derive = (password, salt) => new Promise((ok, fail) => scrypt(password.normalize("NFC"), salt, 32, {
	N: 32768,
	r: 8,
	p: 1,
	maxmem: 67108864
}, (e, key) => e ? fail(e) : ok(key)));
async function hashPassword(password) {
	const salt = randomBytes(16);
	return `${salt.toString("base64")}.${(await derive(password, salt)).toString("base64")}`;
}
async function verify(password, stored) {
	const [salt, key] = stored.split(".").map((x) => Buffer.from(x, "base64"));
	return timingSafeEqual(await derive(password, salt), key);
}
var tokenHash = (token) => createHash("sha256").update(token).digest("hex");
var Database = class {
	sql;
	/** Bản trong bộ nhớ, luôn khớp với đĩa vì chỉ một tiến trình ghi. */
	data;
	seq;
	#dummy = hashPassword(randomUUID());
	constructor(file) {
		this.sql = new DatabaseSync(file);
		this.sql.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS records (tbl TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, UNIQUE (tbl, id));
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL,
        person TEXT NOT NULL DEFAULT '', password TEXT NOT NULL, must_change INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS log (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user TEXT NOT NULL, name TEXT NOT NULL,
        tbl TEXT NOT NULL, id TEXT NOT NULL, before TEXT, after TEXT);
    `);
		this.data = this.#load();
		this.seq = Number(this.sql.prepare("SELECT coalesce(max(seq), 0) AS n FROM log").get()?.n);
	}
	#load() {
		const db = {
			version: 2,
			people: [],
			projects: [],
			assignments: [],
			duties: [],
			groups: [],
			settings: []
		};
		for (const r of this.sql.prepare("SELECT tbl, json FROM records ORDER BY rowid").all()) {
			const table = TABLES.find((t) => t === r.tbl);
			if (table) {
				const x = JSON.parse(String(r.json));
				db[table].push(table === "projects" ? upgrade(x) : x);
			}
		}
		if (db.projects.length && !db.settings.length) db.settings.push(EARLIER);
		return db;
	}
	#transaction(work) {
		this.sql.exec("BEGIN IMMEDIATE");
		try {
			const out = work();
			this.sql.exec("COMMIT");
			return out;
		} catch (e) {
			this.sql.exec("ROLLBACK");
			throw e;
		}
	}
	current = (c) => this.data[c.table].find((x) => x.id === c.id) ?? null;
	/** Ghi cả nhóm thay đổi hoặc không ghi gì. Trả về các bản ghi sau khi ghép. */
	write(changes, user) {
		const next = apply(this.data, changes);
		const error = validate(next);
		if (error) throw new InvalidError(error);
		const old = new Map(TABLES.map((t) => [t, new Map(this.data[t].map((x) => [x.id, x]))]));
		const fresh = new Map(TABLES.map((t) => [t, new Map(next[t].map((x) => [x.id, x]))]));
		const put = this.sql.prepare("INSERT INTO records (tbl, id, json) VALUES (?, ?, ?) ON CONFLICT (tbl, id) DO UPDATE SET json = excluded.json");
		const drop = this.sql.prepare("DELETE FROM records WHERE tbl = ? AND id = ?");
		const note = this.sql.prepare("INSERT INTO log (at, user, name, tbl, id, before, after) VALUES (?, ?, ?, ?, ?, ?, ?)");
		const at = (/* @__PURE__ */ new Date()).toISOString();
		let seq = this.seq;
		const saved = this.#transaction(() => changes.flatMap(({ table, id }) => {
			const before = old.get(table)?.get(id) ?? null, after = fresh.get(table)?.get(id) ?? null;
			if (before === after) return [];
			if (after) put.run(table, id, JSON.stringify(after));
			else drop.run(table, id);
			seq = Number(note.run(at, user.id, user.name, table, id, before && JSON.stringify(before), after && JSON.stringify(after)).lastInsertRowid);
			return [{
				table,
				id,
				before,
				after
			}];
		}));
		this.data = next;
		this.seq = seq;
		return saved;
	}
	log(before, limit = 100) {
		return this.sql.prepare("SELECT * FROM log WHERE seq < ? ORDER BY seq DESC LIMIT ?").all(before, limit).map((r) => ({
			seq: Number(r.seq),
			at: String(r.at),
			name: String(r.name),
			table: String(r.tbl),
			id: String(r.id),
			before: r.before ? JSON.parse(String(r.before)) : null,
			after: r.after ? JSON.parse(String(r.after)) : null
		}));
	}
	backup(file) {
		this.sql.prepare("VACUUM INTO ?").run(file);
	}
	close() {
		this.sql.close();
	}
	accounts = () => this.sql.prepare("SELECT * FROM users ORDER BY rowid").all().map((r) => account(r));
	async createUser(u, onlyFirst = false) {
		const password = await hashPassword(u.password);
		if (onlyFirst && this.accounts().length) throw new InvalidError("Đã có tài khoản quản trị.");
		if (this.accounts().some((a) => a.username === u.username)) throw new InvalidError("Tên đăng nhập này đã có.");
		const id = randomUUID();
		this.sql.prepare("INSERT INTO users (id, username, name, role, person, password, must_change) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, u.username, u.name, u.role, u.person, password, u.mustChange ? 1 : 0);
		return id;
	}
	updateUser(id, v) {
		this.#transaction(() => {
			this.sql.prepare("UPDATE users SET name = ?, role = ?, person = ?, active = ? WHERE id = ?").run(v.name, v.role, v.person, v.active ? 1 : 0, id);
			if (!this.accounts().some((a) => a.active && a.role === "admin")) throw new InvalidError("Phải còn ít nhất một tài khoản quản trị đang hoạt động.");
			if (!v.active) this.sql.prepare("DELETE FROM sessions WHERE user = ?").run(id);
		});
	}
	/** Đổi mật khẩu và đăng xuất mọi thiết bị của người này. */
	async setPassword(id, password, mustChange) {
		const hash = await hashPassword(password);
		this.#transaction(() => {
			this.sql.prepare("UPDATE users SET password = ?, must_change = ? WHERE id = ?").run(hash, mustChange ? 1 : 0, id);
			this.sql.prepare("DELETE FROM sessions WHERE user = ?").run(id);
		});
	}
	async checkPassword(username, password) {
		const r = this.sql.prepare("SELECT * FROM users WHERE username = ?").get(username);
		return await verify(password, r ? String(r.password) : await this.#dummy) && r?.active === 1 ? account(r) : null;
	}
	openSession(user) {
		const token = randomBytes(32).toString("base64url");
		this.sql.prepare("DELETE FROM sessions WHERE expires < ?").run(Date.now());
		this.sql.prepare("INSERT INTO sessions (token, user, expires) VALUES (?, ?, ?)").run(tokenHash(token), user, Date.now() + SESSION_DAYS * 864e5);
		return {
			token,
			maxAge: SESSION_DAYS * 86400
		};
	}
	closeSession(token) {
		this.sql.prepare("DELETE FROM sessions WHERE token = ?").run(tokenHash(token));
	}
	sessionUser(token) {
		const r = this.sql.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user WHERE s.token = ? AND s.expires > ? AND u.active = 1").get(tokenHash(token), Date.now());
		return r ? account(r) : null;
	}
};
// server/app.ts
/** Đánh dấu trang do máy chủ này phục vụ, để giao diện biết phải đăng nhập thay vì lưu trong trình duyệt. */
var SERVER_META = "<meta name=\"qlda-server\" content=\"1\">";
var MAX_BODY = 0xa00000;
var COOKIE = "qlda";
var TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".ico": "image/x-icon",
	".woff2": "font/woff2",
	".json": "application/json"
};
var HttpError = class extends Error {
	status;
	constructor(status, message) {
		super(message);
		this.status = status;
	}
};
/** Đọc sẵn toàn bộ giao diện vào bộ nhớ: không có đường dẫn nào từ ngoài chạm tới ổ đĩa. */
function readStatic(dist) {
	const files = /* @__PURE__ */ new Map();
	for (const e of fs.readdirSync(dist, {
		recursive: true,
		withFileTypes: true
	})) {
		if (!e.isFile()) continue;
		const file = path.join(e.parentPath, e.name);
		const url = "/" + path.relative(dist, file).split(path.sep).join("/");
		let body = fs.readFileSync(file);
		if (url === "/index.html") body = Buffer.from(body.toString("utf8").replace("<head>", `<head>${SERVER_META}`));
		files.set(url, {
			body,
			type: TYPES[path.extname(e.name)] ?? "application/octet-stream"
		});
	}
	return files;
}
function createApp({ db, dist, trustProxy = false }) {
	const files = readStatic(dist);
	const listeners = /* @__PURE__ */ new Map();
	const tell = (event, data) => {
		for (const res of listeners.keys()) res.write(`event: ${event}\ndata: ${data}\n\n`);
	};
	const fails = /* @__PURE__ */ new Map();
	const WINDOW = 9e5;
	const blocked = (key, max) => {
		const f = fails.get(key);
		if (f && f.until < Date.now()) fails.delete(key);
		return (fails.get(key)?.n ?? 0) >= max;
	};
	const fail = (key) => {
		if (fails.size > 1e4) {
			for (const [k, f] of fails) if (f.until < Date.now()) fails.delete(k);
		}
		fails.set(key, {
			n: (fails.get(key)?.n ?? 0) + 1,
			until: Date.now() + WINDOW
		});
	};
	const ip = (req) => trustProxy && String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1)?.trim() || req.socket.remoteAddress || "";
	const token = (req) => /(?:^|;\s*)qlda=([\w-]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "";
	const setCookie = (req, res, value, maxAge) => {
		const secure = trustProxy && req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
		res.setHeader("Set-Cookie", `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`);
	};
	/** Chỉ người ngồi tại máy chủ mới tạo được tài khoản đầu tiên. Kiểm tra cả Host để chặn trang lạ trỏ tên miền về localhost. */
	const atServer = (req) => [
		"127.0.0.1",
		"::1",
		"::ffff:127.0.0.1"
	].includes(req.socket.remoteAddress ?? "") && !req.headers["x-forwarded-for"] && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? "");
	const send = (res, status, body) => {
		res.writeHead(status, {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": "no-store"
		});
		res.end(JSON.stringify(body));
	};
	async function body(req) {
		if (!req.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
		const parts = [];
		let size = 0;
		for await (const part of req) {
			size += part.length;
			if (size > MAX_BODY) throw new HttpError(413, "Dữ liệu gửi lên quá lớn.");
			parts.push(part);
		}
		try {
			const v = JSON.parse(Buffer.concat(parts).toString("utf8"));
			if (v && typeof v === "object" && !Array.isArray(v)) return v;
		} catch {}
		throw new HttpError(400, "Yêu cầu không hợp lệ.");
	}
	const text = (v, label, max = 100) => {
		const s = typeof v === "string" ? v.trim() : "";
		if (!s || s.length > max) throw new HttpError(422, `${label} không hợp lệ.`);
		return s;
	};
	const username = (v) => {
		const s = text(v, "Tên đăng nhập", 40).toLowerCase();
		if (!/^[a-z0-9][a-z0-9._-]*$/.test(s)) throw new HttpError(422, "Tên đăng nhập chỉ gồm chữ không dấu, số, dấu chấm và gạch.");
		return s;
	};
	const password = (v) => {
		if (typeof v !== "string" || v.length < 10 || v.length > 200) throw new HttpError(422, "Mật khẩu cần ít nhất 10 ký tự.");
		return v;
	};
	const role = (v) => {
		if (typeof v !== "string" || !Object.hasOwn(ROLES, v)) throw new HttpError(422, "Quyền không hợp lệ.");
		return v;
	};
	const person = (v) => {
		if (v === "" || v === void 0) return "";
		if (!db.data.people.some((p) => p.id === v)) throw new HttpError(422, "Không tìm thấy người này trong danh sách nhân sự.");
		return String(v);
	};
	const temporary = () => Array.from({ length: 10 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[randomInt(31)]).join("");
	const publicUser = ({ active: _, ...u }) => u;
	async function api(req, res, url) {
		const route = `${req.method} ${url.pathname}`;
		if (req.method !== "GET") {
			const origin = req.headers.origin;
			if (!origin || !URL.canParse(origin) || new URL(origin).host !== req.headers.host) throw new HttpError(403, "Yêu cầu không đến từ phần mềm này.");
		}
		const me = db.sessionUser(token(req));
		if (route === "GET /api/me") {
			const empty = !db.accounts().length;
			return send(res, 200, {
				user: me && publicUser(me),
				setup: empty ? atServer(req) ? "here" : "elsewhere" : ""
			});
		}
		if (route === "POST /api/setup") {
			if (db.accounts().length) throw new HttpError(409, "Đã có tài khoản quản trị.");
			if (!atServer(req)) throw new HttpError(403, "Chỉ tạo được tài khoản đầu tiên ngay trên máy chạy phần mềm.");
			const b = await body(req);
			const id = await db.createUser({
				username: username(b.username),
				name: text(b.name, "Họ tên"),
				role: "admin",
				person: "",
				password: password(b.password),
				mustChange: false
			}, true);
			const s = db.openSession(id);
			setCookie(req, res, s.token, s.maxAge);
			return send(res, 200, {});
		}
		if (route === "POST /api/login") {
			const b = await body(req);
			const name = typeof b.username === "string" ? b.username.trim().toLowerCase().slice(0, 40) : "";
			const pass = typeof b.password === "string" ? b.password.slice(0, 200) : "";
			const byName = `u:${name}|${ip(req)}`, byIp = `ip:${ip(req)}`;
			if (blocked(byName, 10) || blocked(byIp, 60)) throw new HttpError(429, "Sai quá nhiều lần. Hãy thử lại sau 15 phút.");
			fail(byName);
			fail(byIp);
			const user = await db.checkPassword(name, pass);
			if (!user) throw new HttpError(401, "Sai tên đăng nhập hoặc mật khẩu.");
			fails.delete(byName);
			fails.delete(byIp);
			const s = db.openSession(user.id);
			setCookie(req, res, s.token, s.maxAge);
			return send(res, 200, {});
		}
		if (!me) throw new HttpError(401, "Bạn cần đăng nhập lại.");
		if (route === "POST /api/logout") {
			db.closeSession(token(req));
			setCookie(req, res, "", 0);
			return send(res, 200, {});
		}
		if (route === "POST /api/password") {
			const b = await body(req);
			const key = `pw:${me.id}`;
			if (blocked(key, 10)) throw new HttpError(429, "Sai quá nhiều lần. Hãy thử lại sau 15 phút.");
			fail(key);
			if (!await db.checkPassword(me.username, String(b.current ?? ""))) throw new HttpError(422, "Mật khẩu hiện tại không đúng.");
			fails.delete(key);
			const next = password(b.next);
			if (next === b.current) throw new HttpError(422, "Mật khẩu mới phải khác mật khẩu cũ.");
			await db.setPassword(me.id, next, false);
			const s = db.openSession(me.id);
			setCookie(req, res, s.token, s.maxAge);
			return send(res, 200, {});
		}
		if (me.mustChange) throw new HttpError(403, "Bạn cần đổi mật khẩu trước.");
		if (route === "GET /api/db") return send(res, 200, {
			seq: db.seq,
			db: db.data
		});
		if (route === "GET /api/events") {
			res.writeHead(200, {
				"Content-Type": "text/event-stream",
				"Cache-Control": "no-store",
				"X-Accel-Buffering": "no"
			});
			res.write(`event: db\ndata: ${db.seq}\n\n`);
			listeners.set(res, me.id);
			res.on("close", () => listeners.delete(res));
			return;
		}
		if (route === "POST /api/changes") {
			const { changes } = await body(req);
			const item = (v, id) => v === null || !!v && typeof v === "object" && !Array.isArray(v) && v.id === id;
			if (!(Array.isArray(changes) && changes.length > 0 && changes.every((c) => c && typeof c === "object" && TABLES.includes(c.table) && typeof c.id === "string" && c.id.length > 0 && c.id.length <= 100 && (c.before || c.after) && item(c.before, c.id) && item(c.after, c.id)))) throw new HttpError(400, "Yêu cầu không hợp lệ.");
			const list = changes;
			if (new Set(list.map((c) => `${c.table}/${c.id}`)).size !== list.length) throw new HttpError(400, "Yêu cầu không hợp lệ.");
			if (!list.every((c) => mayChange(me, c, db.current(c)))) throw new HttpError(403, "Bạn không có quyền sửa mục này.");
			const from = db.seq;
			const saved = db.write(list, me);
			if (saved.length) tell("db", db.seq);
			return send(res, 200, {
				from,
				seq: db.seq,
				saved
			});
		}
		if (route === "GET /api/log") {
			if (!canEdit(me)) throw new HttpError(403, "Bạn không có quyền xem nhật ký.");
			const before = Number(url.searchParams.get("before")) || Number.MAX_SAFE_INTEGER;
			return send(res, 200, { log: db.log(before) });
		}
		if (url.pathname === "/api/users" || url.pathname.startsWith("/api/users/")) {
			if (me.role !== "admin") throw new HttpError(403, "Chỉ quản trị mới quản lý được tài khoản.");
			if (route === "GET /api/users") return send(res, 200, { users: db.accounts() });
			const b = await body(req);
			if (route === "POST /api/users") {
				const pass = temporary();
				await db.createUser({
					username: username(b.username),
					name: text(b.name, "Họ tên"),
					role: role(b.role),
					person: person(b.person),
					password: pass,
					mustChange: true
				});
				return send(res, 200, { password: pass });
			}
			const id = url.pathname.slice(11);
			if (!db.accounts().some((a) => a.id === id)) throw new HttpError(404, "Không tìm thấy tài khoản.");
			if (req.method === "PUT") {
				db.updateUser(id, {
					name: text(b.name, "Họ tên"),
					role: role(b.role),
					person: person(b.person),
					active: b.active === true
				});
				tell("user", id);
				return send(res, 200, {});
			}
			if (req.method === "POST" && b.reset === true) {
				if (id === me.id) throw new HttpError(422, "Hãy dùng mục Đổi mật khẩu cho tài khoản của bạn.");
				const pass = temporary();
				await db.setPassword(id, pass, true);
				tell("user", id);
				return send(res, 200, { password: pass });
			}
		}
		throw new HttpError(404, "Không có mục này.");
	}
	const server = createServer(async (req, res) => {
		res.setHeader("X-Content-Type-Options", "nosniff");
		res.setHeader("Referrer-Policy", "same-origin");
		res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
		try {
			const url = new URL(req.url ?? "/", "http://x");
			if (url.pathname.startsWith("/api/")) return await api(req, res, url);
			const name = url.pathname === "/" ? "/index.html" : url.pathname;
			const file = files.get(name);
			if (!file || req.method !== "GET" && req.method !== "HEAD") {
				res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
				return res.end("Không tìm thấy trang.");
			}
			res.writeHead(200, {
				"Content-Type": file.type,
				"Content-Length": file.body.length,
				"Cache-Control": name.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache"
			});
			res.end(req.method === "HEAD" ? void 0 : file.body);
		} catch (e) {
			const [status, message] = e instanceof HttpError ? [e.status, e.message] : e instanceof ConflictError ? [409, "Người khác vừa sửa mục này. Đã tải bản mới nhất, hãy xem rồi sửa lại."] : e instanceof InvalidError ? [422, e.message] : [500, "Máy chủ gặp lỗi."];
			if (status === 500) console.error(e);
			if (res.headersSent) return res.destroy();
			if (status === 413) res.setHeader("Connection", "close");
			send(res, status, { error: message });
		}
	});
	const beat = setInterval(() => {
		for (const res of listeners.keys()) res.write(":\n\n");
	}, 25e3);
	beat.unref();
	server.on("close", () => clearInterval(beat));
	return Object.assign(server, { stop: () => new Promise((done) => {
		server.close(() => done());
		server.closeAllConnections();
	}) });
}
// server/index.ts
var ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
var DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
var BACKUPS = path.join(DATA, "backups");
var PORT = Number(process.env.PORT || 5173);
var HOST = process.env.HOST || "localhost";
fs.mkdirSync(BACKUPS, { recursive: true });
var db = new Database(path.join(DATA, "qlda.db"));
/** Mỗi ngày một bản, giữ 14 bản gần nhất. */
function backup() {
	try {
		const file = path.join(BACKUPS, `qlda-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.db`);
		if (!fs.existsSync(file)) {
			fs.rmSync(`${file}.tmp`, { force: true });
			db.backup(`${file}.tmp`);
			fs.renameSync(`${file}.tmp`, file);
		}
		const old = fs.readdirSync(BACKUPS).filter((f) => /^qlda-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -14);
		for (const f of old) fs.rmSync(path.join(BACKUPS, f), { force: true });
	} catch (e) {
		console.error("Không sao lưu được:", e);
	}
}
backup();
setInterval(backup, 36e5).unref();
var app = createApp({
	db,
	dist: path.join(ROOT, "dist"),
	trustProxy: process.env.TRUST_PROXY === "1"
});
app.on("error", (e) => {
	console.error(e.message);
	process.exit(1);
});
app.listen(PORT, HOST, () => console.log(`Máy chủ đang chạy ở cổng ${PORT}. Dữ liệu: ${DATA}`));
for (const sig of [
	"SIGINT",
	"SIGTERM",
	"SIGHUP"
]) process.on(sig, () => {
	app.stop().then(() => {
		db.close();
		process.exit(0);
	});
});
export {};
