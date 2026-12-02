// SOLO DESARROLLO LOCAL. Imita lo que la app espera de Supabase: /auth/v1 (inicio de sesión) y /rest/v1 (PostgREST real).
// Sin dependencias: solo módulos de Node. Los datos viven en el Postgres local; la autenticación firma JWT con un secreto local.
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Almacenamiento local de archivos (reemplaza a Supabase Storage solo en desarrollo). No aplica las políticas de Storage de la base.
const RAIZ_ARCHIVOS = process.env.STORAGE_DIR ?? path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../.tools/local-storage");
const rutaArchivo = (bucketYRuta) => {
  const destino = path.resolve(RAIZ_ARCHIVOS, decodeURIComponent(bucketYRuta));
  if (!destino.startsWith(RAIZ_ARCHIVOS + path.sep)) throw new Error("ruta inválida");   // sin salirse de la carpeta
  return destino;
};
const PUERTO = Number(process.env.GW_PORT ?? 54321);
const REST = process.env.REST_URL ?? "http://127.0.0.1:54322";
const SECRETO = process.env.JWT_SECRET;
if (!SECRETO || SECRETO.length < 32) { console.error("Falta JWT_SECRET (32+ caracteres)"); process.exit(1); }

const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
export const firmar = (carga, seg = 3600) => {
  const ahora = Math.floor(Date.now() / 1000);
  const cuerpo = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ iat: ahora, exp: ahora + seg, ...carga })}`;
  return `${cuerpo}.${crypto.createHmac("sha256", SECRETO).update(cuerpo).digest("base64url")}`;
};
const verificar = (t) => {
  const [h, c, s] = String(t ?? "").split(".");
  if (!s) return null;
  const esperado = crypto.createHmac("sha256", SECRETO).update(`${h}.${c}`).digest();
  const dado = Buffer.from(s, "base64url");
  if (dado.length !== esperado.length || !crypto.timingSafeEqual(dado, esperado)) return null;
  const p = JSON.parse(Buffer.from(c, "base64url").toString());
  return p.exp && p.exp < Date.now() / 1000 ? null : p;
};

export const CLAVE_ANON = firmar({ role: "anon", iss: "local" }, 10 * 365 * 86400);
export const CLAVE_SERVICIO = firmar({ role: "service_role", iss: "local" }, 10 * 365 * 86400);
if (process.argv[2] === "claves") { console.log(JSON.stringify({ anon: CLAVE_ANON, service: CLAVE_SERVICIO })); process.exit(0); }

const rpc = async (fn, args) => {
  const r = await fetch(`${REST}/rpc/${fn}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${CLAVE_SERVICIO}` }, body: JSON.stringify(args) });
  return r.ok ? r.json() : null;
};
const usuarioPublico = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, factors: [], identities: [], created_at: new Date().toISOString() });
const sesion = (u) => {
  const exp = 3600;
  const acceso = firmar({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", aal: "aal1", amr: [{ method: "password", timestamp: Math.floor(Date.now() / 1000) }], session_id: crypto.randomUUID() }, exp);
  const refresco = firmar({ sub: u.id, tipo: "refresh" }, 30 * 86400);
  return { access_token: acceso, token_type: "bearer", expires_in: exp, expires_at: Math.floor(Date.now() / 1000) + exp, refresh_token: refresco, user: usuarioPublico(u) };
};

const cuerpoDe = (req) => new Promise((ok) => { const p = []; req.on("data", (d) => p.push(d)); req.on("end", () => ok(Buffer.concat(p))); });
const json = (res, estado, obj) => { res.writeHead(estado, { "content-type": "application/json" }); res.end(obj === null ? "" : JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  res.setHeader("access-control-allow-origin", req.headers.origin ?? "*");
  res.setHeader("access-control-allow-credentials", "true");
  res.setHeader("access-control-allow-headers", req.headers["access-control-request-headers"] ?? "*");
  res.setHeader("access-control-allow-methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("access-control-expose-headers", "content-range,content-profile,preference-applied");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  try {
    if (url.pathname.startsWith("/rest/v1/")) {
      const cuerpo = await cuerpoDe(req);
      const cab = { ...req.headers, host: new URL(REST).host };
      delete cab["content-length"]; delete cab.connection; delete cab["accept-encoding"];
      const r = await fetch(REST + url.pathname.slice("/rest/v1".length) + url.search, { method: req.method, headers: cab, body: ["GET", "HEAD"].includes(req.method) ? undefined : cuerpo });
      const sal = Object.fromEntries([...r.headers].filter(([k]) => !["content-encoding", "content-length", "transfer-encoding", "connection"].includes(k)));
      res.writeHead(r.status, sal); return res.end(Buffer.from(await r.arrayBuffer()));
    }
    if (url.pathname === "/auth/v1/token") {
      const b = JSON.parse((await cuerpoDe(req)).toString() || "{}");
      const modo = url.searchParams.get("grant_type");
      let id = null;
      if (modo === "password") id = await rpc("dev_login", { p_email: b.email ?? "", p_password: b.password ?? "" });
      else if (modo === "refresh_token") { const p = verificar(b.refresh_token); if (p?.tipo === "refresh") id = p.sub; }
      const u = id ? await rpc("dev_usuario", { p_id: id }) : null;
      return u ? json(res, 200, sesion(u)) : json(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials", code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    if (url.pathname === "/auth/v1/health") return json(res, 200, { name: "sepelio-local-auth", description: "Autenticación local de desarrollo" });
    if (url.pathname === "/auth/v1/user") {
      const p = verificar((req.headers.authorization ?? "").replace(/^Bearer /, ""));
      const u = p?.sub ? await rpc("dev_usuario", { p_id: p.sub }) : null;
      return u ? json(res, 200, usuarioPublico(u)) : json(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
    }
    if (url.pathname === "/auth/v1/logout") { await cuerpoDe(req); return json(res, 204, null); }
    if (url.pathname.startsWith("/auth/v1/factors")) return json(res, 400, { code: 400, msg: "El segundo factor no está disponible en el entorno local" });
    if (url.pathname.startsWith("/storage/v1/object/")) {
      const resto = url.pathname.slice("/storage/v1/object/".length);
      const sesionOk = () => { const p = verificar((req.headers.authorization ?? "").replace(/^Bearer /, "")); return p && (p.role === "authenticated" || p.role === "service_role"); };
      if (req.method === "GET" && resto.startsWith("sign/")) {            // descarga con enlace firmado
        const objeto = resto.slice("sign/".length);
        const t = verificar(url.searchParams.get("token"));
        if (!t || t.url !== decodeURIComponent(objeto)) return json(res, 400, { error: "InvalidJWT", message: "Enlace vencido o inválido" });
        const f = rutaArchivo(objeto);
        if (!fs.existsSync(f)) return json(res, 404, { error: "not_found", message: "Archivo inexistente" });
        const nombre = url.searchParams.get("download");
        const cab = { "content-type": fs.readFileSync(f + ".tipo", "utf8") };
        if (nombre !== null) cab["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(nombre || path.basename(f))}`;
        res.writeHead(200, cab); return res.end(fs.readFileSync(f));
      }
      if (!sesionOk()) return json(res, 401, { error: "Unauthorized", message: "Sesión requerida" });
      if (req.method === "POST" && resto.startsWith("sign/")) {           // crear enlace firmado
        const objeto = resto.slice("sign/".length); await cuerpoDe(req);
        if (!fs.existsSync(rutaArchivo(objeto))) return json(res, 400, { error: "not_found", message: "Object not found" });
        const token = firmar({ url: decodeURIComponent(objeto) }, 300);
        return json(res, 200, { signedURL: `/object/sign/${objeto}?token=${token}` });
      }
      if (req.method === "POST" || req.method === "PUT") {               // subir
        const f = rutaArchivo(resto); const cuerpo = await cuerpoDe(req);
        if (fs.existsSync(f) && req.headers["x-upsert"] !== "true" && req.method === "POST") return json(res, 409, { error: "Duplicate", message: "The resource already exists", statusCode: "409" });
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, cuerpo); fs.writeFileSync(f + ".tipo", req.headers["content-type"] ?? "application/octet-stream");
        return json(res, 200, { Id: crypto.randomUUID(), Key: decodeURIComponent(resto) });
      }
      return json(res, 405, { message: "Método no soportado en el almacenamiento local" });
    }
    if (url.pathname.startsWith("/storage/v1/")) return json(res, 501, { statusCode: "501", error: "not_implemented", message: "Esta operación de almacenamiento no está disponible en el entorno local" });
    json(res, 404, { message: "No encontrado" });
  } catch (e) { json(res, 500, { message: String(e) }); }
}).listen(PUERTO, "127.0.0.1", () => console.log(`Supabase local escuchando en http://127.0.0.1:${PUERTO}`));
