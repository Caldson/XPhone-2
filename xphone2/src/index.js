import { json, corsHeaders, preflight } from "./http.js";

export class XPhone2 {
	constructor(state, env) {
		this.state = state;   // ← DurableObjectState，里面有 .storage
		this.env = env;
	}

	async dispatch(action, params = {}) {
		switch (action) {
			case "health":
				return { status: 200, body: { ok: true, t: Date.now() } };
			default:
				return { status: 404, body: { ok: false, error: "Unknown action: " + action } };
		}
	}
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		const path = url.pathname;
		const method = request.method;

		if (method === "OPTIONS") {
			return preflight();
		}
		// 基础API
		if (path === "/api/hello") {
			return json({ ok: true, message: "Hello XPhone 2!" }, 200, request);
		}
		if (path === "/api/health") {
			try {
				const doRes = await env.XPHONE2.get(env.XPHONE2.idFromName("global")).fetch("/api/health");
				return json({ ok: true, worker_ok: true, do_status: doRes.status }, 200, request);
			} catch (e) {
				return json({ ok: false, worker_ok: true, error: String(e && e.message ? e.message : e) }, 503, request);
			}
		}
		if (path === "/api/timenow") {
			return json({ ok: true, time: Date.now() }, 200, request);
		}
		if (path === "/api/ping") {
			return json({ ok: true, message: "Pong!" }, 200, request);
		}
		// KV and DurableObject API (Must not use this out the website.)
		if (path === "/api/do/put") { 
			const key = url.searchParams.get("key");
			if (!key) {
				return json({ ok: false, error: "Missing key" }, 400, request);
			}
			const value = url.searchParams.get("value");
			if (!value) {
				return json({ ok: false, error: "Missing value" }, 400, request);
			}
			this.state.storage.set(key, value);
		}
		if (path === "/api/do/get") {
			const key = url.searchParams.get("key");
			if (!key) {
				return json({ ok: false, error: "Missing key" }, 400, request);
			}
			const value = this.state.storage.get(key);
			if (value === undefined) {
				return json({ ok: false, error: "Key not found" }, 404, request);
			}
		}
		if (path === "/api/do/delete") {
			const key = url.searchParams.get("key");
			if (!key) {
				return json({ ok: false, error: "Missing key" }, 400, request);
			}
			this.state.storage.delete(key);
		}
		if (path === "/api/do/list") {
			const data = this.state.storage.list();
			return json({ ok: true, data }, 200, request);
		}
		if (path === "/api/kv/put") {
			const key = url.searchParams.get("key");
			if (!key) {
				return json({ ok: false, error: "Missing key" }, 400, request);
			}
			const value = url.searchParams.get("value");
			if (!value) {
				return json({ ok: false, error: "Missing value" }, 400, request);
			}
			this.env.xphone2kv.put(key, value);
		}
		if (path === "/api/kv/get") {
			const key = url.searchParams.get("key");
			if (!key) {
				return json({ ok: false, error: "Missing key" }, 400, request);
			}
			const value = await this.env.xphone2kv.get(key);
			if (value === null) {
				return json({ ok: false, error: "Key not found" }, 404, request);
			}
		}
		if (path === "/api/kv/delete") {
			const key = url.searchParams.get("key");
			if (!key) {
				return json({ ok: false, error: "Missing key" }, 400, request);
			}
			await this.env.xphone2kv.delete(key);
		}
		if (path === "/api/kv/list") {
			const data = await this.env.xphone2kv.list();
			return json({ ok: true, data }, 200, request);
		}
		// XPNet2 API
		if (path === "/api/xpnet2/login") {
			return this.xpnet2HandleLogin(request);
		}
		if (path === "/api/xpnet2/register") {
			return this.xpnet2HandleRegister(request);
		}
		if (path === "/api/xpnet2/logout") {
			return this.xpnet2HandleLogout(request);
		}
		if (path === "/api/xpnet2/deleteexptoken") {
			return this.xpnet2HandleDeleteExpToken(request);
		}
		if (path === "/api/xpnet2/me") {
			return this.xpnet2HandleMe(request);
		}
		// XPhone2 API
		if (path === "/api/xphone2/buylink/add") { // Must not use this in production.
			return this.xphone2HandleBuyLinkAdd(request);
		}
		if (path === "/api/xphone2/buylink/check") { // Must not use this in production.
			return this.xphone2HandleBuyLinkCheck(request);
		}
		if (path === "/api/xphone2/buylink/delete") { // Must not use this in production.
			return this.xphone2HandleBuyLinkDelete(request);
		}

		// 兜底：避免 "The script will never generate a response"
		return json({ ok: false, error: "Not found" }, 404, request);
	},
	async xpnet2HandleLogin(request) {
		const name = url.searchParams.get("name");
		const password = url.searchParams.get("password");
		let expireTime = url.searchParams.get("expireTime");
		if (!name || !password) {
			return json({ ok: false, error: "Missing name or password" }, 400, request);
		}
		if (!this.state.storage.get(`user:${name}`) || this.state.storage.get(`user:${name}`) !== password) {
			return json({ ok: false, error: "Invalid name or password" }, 404, request);
		}
		if (!expireTime) {
			expireTime = 60 * 60 * 1000; // 默认1小时过期
		} else {
			if (expireTime == "0") {
				expireTime = 10 * 60 * 1000; // 0 10分钟过期
			} else if (expireTime == "1") {
				expireTime = 30 * 60 * 1000; // 1 30分钟过期
			} else if (expireTime == "2") {
				expireTime = 60 * 60 * 1000; // 2 1小时过期
			} else if (expireTime == "3") {
				expireTime = 2 * 60 * 60 * 1000; // 3 2小时过期
			} else if (expireTime == "4") {
				expireTime = 6 * 60 * 60 * 1000; // 4 6小时过期
			} else if (expireTime == "5") {
				expireTime = 10 * 60 * 60 * 1000; // 5 10小时过期
			} else if (expireTime == "6") {
				expireTime = 12 * 60 * 60 * 1000; // 6 12小时过期
			} else {
				return json({ ok: false, error: "Invalid expireTime", detail: `The expireTime ${expireTime} is not support. These are the supported expireTime.\nBoth string or number correct:\n0: 10m\n1: 30m\n2: 1h\n3: 2h\n4: 6h\n5: 10h\n6: 12h` }, 400, request);
			}
		}
		const token = crypto.randomUUID();
		const nowTime = Date.now();
		this.state.storage.put(`token:${token}`, {
			name,
			createAt: nowTime,
			expireAt: nowTime + expireTime,
		});
		return json({ ok: true, token }, 200, request)
	},
	async xpnet2HandleRegister(request) {
		const name = url.searchParams.get("name");
		const password = url.searchParams.get("password");
		if (!name || !password) {
			return json({ ok: false, error: "Missing name or password" }, 400, request);
		}
		this.state.storage.put(`user:${name}`, password);
		return json({ ok: true}, 200, request)
	},
	async xpnet2HandleLogout(request) {
		const token = url.searchParams.get("token");
		if (!token) {return json({ ok: false, error: "Missing token" }, 400, request);}
		if (!this.state.storage.get(`token:${token}`)) {return json({ ok: false, error: "Invalid token" }, 404, request);}
		if (this.tokenExpires(token)) {
			this.state.storage.delete(`token:${token}`);
			return json({ ok: false, error: "Token has expired" }, 404, request);
		}
		this.state.storage.delete(`token:${token}`);
		return json({ ok: true}, 200, request)
	},
	async xpnet2HandleDeleteExpToken(request) {
		let deleteCount = 0;
		for (const key of this.state.storage.keys()) {
			if (key.startsWith("token:")) {
				let token = this.state.storage.get(key);
				if (token.expireAt < Date.now()) {
					this.state.storage.delete(key);
					deleteCount++;
				}
			}
		}
		return json({ ok: true, deleteCount }, 200, request)
	},
	async xpnet2HandleMe(request) {
		const token = url.searchParams.get("token");
		if (!token) {return json({ ok: false, error: "Missing token" }, 400, request);}
		if (!this.state.storage.get(`token:${token}`)) {return json({ ok: false, error: "Invalid token" }, 404, request);}
		if (this.tokenExpires(token)) {
			this.state.storage.delete(`token:${token}`);
			return json({ ok: false, error: "Token has expired" }, 404, request);
		}
		let name = this.state.storage.get(`token:${token}`).name;
		return json({ ok: true, name, tokenCreateAt: this.state.storage.get(`token:${token}`).createAt, tokenExpireAt: this.state.storage.get(`token:${token}`).expireAt }, 200, request)
	},
	async tokenExpires(token) {
		return this.state.storage.get(`token:${token}`).expireAt < Date.now();
	},
	async xphone2HandleBuyLinkAdd(request) {
		// Must not use this in production.
		const adminName = url.searchParams.get("adminName");
		const adminPassword = url.searchParams.get("adminPassword");
		const link = url.searchParams.get("link");
		if (!link) {return json({ ok: false, error: "Missing link" }, 400, request);}
		if (!adminName || !adminPassword) {return json({ ok: false, error: "Missing adminName or adminPassword" }, 400, request);}
		if (adminName !== "admin" || adminPassword !== "100%Security") {return json({ ok: false, error: "Invalid adminName or adminPassword" }, 400, request);}
		this.state.storage.put(`xphone2link:${link}`, {createAt: Date.now()});
		return json({ ok: true }, 200, request)
	},
	async xphone2HandleBuyLinkCheck(request) {
		// Must not use this in production.
		const link = url.searchParams.get("link");
		if (!link) {return json({ ok: false, error: "Missing link" }, 400, request);}
		if (!this.state.storage.get(`xphone2link:${link}`)) {return json({ ok: true, valid: false }, 200, request);}
		return json({ ok: true, valid:true, createAt: this.state.storage.get(`xphone2link:${link}`).createAt }, 200, request)
	},
	async xphone2HandleBuyLinkDelete(request) {
		// Must not use this in production.
		const adminName = url.searchParams.get("adminName");
		const adminPassword = url.searchParams.get("adminPassword");
		const link = url.searchParams.get("link");
		if (!link) {return json({ ok: false, error: "Missing link" }, 400, request);}
		if (!adminName || !adminPassword) {return json({ ok: false, error: "Missing adminName or adminPassword" }, 400, request);}
		if (adminName !== "admin" || adminPassword !== "100%Security") {return json({ ok: false, error: "Invalid adminName or adminPassword" }, 400, request);}
		if (!this.state.storage.get(`xphone2link:${link}`)) {return json({ ok: false, error: "Invalid link" }, 404, request);};
		this.state.storage.delete(`xphone2link:${link}`);
		return json({ ok: true }, 200, request)
	}
};