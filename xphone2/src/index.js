import { json, preflight } from "./http.js";

/**
 * Durable Object: holds all stateful logic (users, tokens, buy links).
 * The Worker fetch() below only routes requests to it.
 */
export class XPhone2 {
	constructor(state, env) {
		this.state = state;
		this.env = env;
	}

	async fetch(request) {
		const url = new URL(request.url);
		const path = url.pathname;

		if (request.method === "OPTIONS") return preflight();

		// XPNet2
		if (path === "/api/xpnet2/login") return this.xpnet2HandleLogin(url, request);
		if (path === "/api/xpnet2/register") return this.xpnet2HandleRegister(url, request);
		if (path === "/api/xpnet2/logout") return this.xpnet2HandleLogout(url, request);
		if (path === "/api/xpnet2/deleteexptoken") return this.xpnet2HandleDeleteExpToken(request);
		if (path === "/api/xpnet2/me") return this.xpnet2HandleMe(url, request);

		// XPhone2 buy link
		if (path === "/api/xphone2/buylink/add") return this.xphone2HandleBuyLinkAdd(url, request);
		if (path === "/api/xphone2/buylink/check") return this.xphone2HandleBuyLinkCheck(url, request);
		if (path === "/api/xphone2/buylink/delete") return this.xphone2HandleBuyLinkDelete(url, request);

		// DO storage debug
		if (path === "/api/do/put") return this.doPut(url, request);
		if (path === "/api/do/get") return this.doGet(url, request);
		if (path === "/api/do/delete") return this.doDelete(url, request);
		if (path === "/api/do/list") return this.doList(request);

		return json({ ok: false, error: "Not found" }, 404, request);
	}

	/* ---------------- XPNet2 ---------------- */

	async xpnet2HandleLogin(url, request) {
		const name = url.searchParams.get("name");
		const password = url.searchParams.get("password");
		let expireTime = url.searchParams.get("expireTime");

		if (!name || !password) {
			return json({ ok: false, error: "Missing name or password" }, 400, request);
		}

		const stored = await this.state.storage.get(`user:${name}`);
		if (!stored || stored !== password) {
			return json({ ok: false, error: "Invalid name or password" }, 404, request);
		}

		if (!expireTime) {
			expireTime = 60 * 60 * 1000;
		} else {
			const map = {
				"0": 10 * 60 * 1000,
				"1": 30 * 60 * 1000,
				"2": 60 * 60 * 1000,
				"3": 2 * 60 * 60 * 1000,
				"4": 6 * 60 * 60 * 1000,
				"5": 10 * 60 * 60 * 1000,
				"6": 12 * 60 * 60 * 1000,
			};
			if (!(expireTime in map)) {
				return json({
					ok: false,
					error: "Invalid expireTime",
					detail:
						"The expireTime " + expireTime + " is not supported. Supported values:\n" +
						"0: 10m\n1: 30m\n2: 1h\n3: 2h\n4: 6h\n5: 10h\n6: 12h",
				}, 400, request);
			}
			expireTime = map[expireTime];
		}

		const token = crypto.randomUUID();
		const nowTime = Date.now();
		await this.state.storage.put(`token:${token}`, {
			name,
			createAt: nowTime,
			expireAt: nowTime + expireTime,
		});
		return json({ ok: true, token }, 200, request);
	}

	async xpnet2HandleRegister(url, request) {
		const name = url.searchParams.get("name");
		const password = url.searchParams.get("password");
		if (!name || !password) {
			return json({ ok: false, error: "Missing name or password" }, 400, request);
		}
		if (await this.state.storage.get(`user:${name}`)) {
			return json({ ok: false, error: "User already exists" }, 409, request);
		}
		await this.state.storage.put(`user:${name}`, password);
		return json({ ok: true }, 200, request);
	}

	async xpnet2HandleLogout(url, request) {
		const token = url.searchParams.get("token");
		if (!token) return json({ ok: false, error: "Missing token" }, 400, request);

		const data = await this.state.storage.get(`token:${token}`);
		if (!data) return json({ ok: false, error: "Invalid token" }, 404, request);

		await this.state.storage.delete(`token:${token}`);
		if (data.expireAt < Date.now()) {
			return json({ ok: false, error: "Token has expired" }, 404, request);
		}
		return json({ ok: true }, 200, request);
	}

	async xpnet2HandleDeleteExpToken(request) {
		let deleteCount = 0;
		const list = await this.state.storage.list({ prefix: "token:" });
		const now = Date.now();
		for (const [key, value] of list.entries()) {
			if (value && value.expireAt && value.expireAt < now) {
				await this.state.storage.delete(key);
				deleteCount++;
			}
		}
		return json({ ok: true, deleteCount }, 200, request);
	}

	async xpnet2HandleMe(url, request) {
		const token = url.searchParams.get("token");
		if (!token) return json({ ok: false, error: "Missing token" }, 400, request);

		const data = await this.state.storage.get(`token:${token}`);
		if (!data) return json({ ok: false, error: "Invalid token" }, 404, request);
		if (data.expireAt < Date.now()) {
			await this.state.storage.delete(`token:${token}`);
			return json({ ok: false, error: "Token has expired" }, 404, request);
		}
		return json({
			ok: true,
			name: data.name,
			tokenCreateAt: data.createAt,
			tokenExpireAt: data.expireAt,
		}, 200, request);
	}

	/* ---------------- XPhone2 buy link ---------------- */

	async xphone2HandleBuyLinkAdd(url, request) {
		// Must not use this in production.
		const adminName = url.searchParams.get("adminName");
		const adminPassword = url.searchParams.get("adminPassword");
		const link = url.searchParams.get("link");

		if (!link) return json({ ok: false, error: "Missing link" }, 400, request);
		if (!adminName || !adminPassword) {
			return json({ ok: false, error: "Missing adminName or adminPassword" }, 400, request);
		}
		if (adminName !== "admin" || adminPassword !== "100%Security") {
			return json({ ok: false, error: "Invalid adminName or adminPassword" }, 400, request);
		}
		await this.state.storage.put(`xphone2link:${link}`, { createAt: Date.now() });
		return json({ ok: true }, 200, request);
	}

	async xphone2HandleBuyLinkCheck(url, request) {
		// Must not use this in production.
		const link = url.searchParams.get("link");
		if (!link) return json({ ok: false, error: "Missing link" }, 400, request);

		const data = await this.state.storage.get(`xphone2link:${link}`);
		if (!data) return json({ ok: true, valid: false }, 200, request);
		return json({ ok: true, valid: true, createAt: data.createAt }, 200, request);
	}

	async xphone2HandleBuyLinkDelete(url, request) {
		// Must not use this in production.
		const adminName = url.searchParams.get("adminName");
		const adminPassword = url.searchParams.get("adminPassword");
		const link = url.searchParams.get("link");

		if (!link) return json({ ok: false, error: "Missing link" }, 400, request);
		if (!adminName || !adminPassword) {
			return json({ ok: false, error: "Missing adminName or adminPassword" }, 400, request);
		}
		if (adminName !== "admin" || adminPassword !== "100%Security") {
			return json({ ok: false, error: "Invalid adminName or adminPassword" }, 400, request);
		}
		if (!(await this.state.storage.get(`xphone2link:${link}`))) {
			return json({ ok: false, error: "Invalid link" }, 404, request);
		}
		await this.state.storage.delete(`xphone2link:${link}`);
		return json({ ok: true }, 200, request);
	}

	/* ---------------- DO storage debug ---------------- */

	async doPut(url, request) {
		const key = url.searchParams.get("key");
		if (!key) return json({ ok: false, error: "Missing key" }, 400, request);
		const value = url.searchParams.get("value");
		if (!value) return json({ ok: false, error: "Missing value" }, 400, request);
		await this.state.storage.put(key, value);
		return json({ ok: true }, 200, request);
	}

	async doGet(url, request) {
		const key = url.searchParams.get("key");
		if (!key) return json({ ok: false, error: "Missing key" }, 400, request);
		const value = await this.state.storage.get(key);
		if (value === undefined) return json({ ok: false, error: "Key not found" }, 404, request);
		return json({ ok: true, value }, 200, request);
	}

	async doDelete(url, request) {
		const key = url.searchParams.get("key");
		if (!key) return json({ ok: false, error: "Missing key" }, 400, request);
		await this.state.storage.delete(key);
		return json({ ok: true }, 200, request);
	}

	async doList(request) {
		const list = await this.state.storage.list();
		return json({ ok: true, data: Object.fromEntries(list.entries()) }, 200, request);
	}
};

/* ---------------- Worker entry ---------------- */

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		const path = url.pathname;
		const method = request.method;

		if (method === "OPTIONS") return preflight();

		// Stateless APIs
		if (path === "/api/hello") {
			return json({ ok: true, message: "Hello XPhone 2!" }, 200, request);
		}
		if (path === "/api/health") {
			try {
				const stub = env.XPHONE2.get(env.XPHONE2.idFromName("global"));
				const doRes = await stub.fetch(request);
				return json({ ok: true, worker_ok: true, do_status: doRes.status }, 200, request);
			} catch (e) {
				return json({
					ok: false,
					worker_ok: true,
					error: String(e && e.message ? e.message : e),
				}, 503, request);
			}
		}
		if (path === "/api/timenow") {
			return json({ ok: true, time: Date.now() }, 200, request);
		}
		if (path === "/api/ping") {
			return json({ ok: true, message: "Pong!" }, 200, request);
		}

		// Stateful APIs -> forward to Durable Object
		if (
			path.startsWith("/api/do/") ||
			path.startsWith("/api/kv/") ||
			path.startsWith("/api/xpnet2/") ||
			path.startsWith("/api/xphone2/")
		) {
			const stub = env.XPHONE2.get(env.XPHONE2.idFromName("global"));
			return stub.fetch(request);
		}

		return json({ ok: false, error: "Not found" }, 404, request);
	},
};