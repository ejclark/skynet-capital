// The three storage calls a copy needs (put, head, get) against Cloudflare R2's S3-compatible API.
//
// Hand-signed (AWS Signature Version 4) rather than an SDK: it is forty lines, and a new runtime
// package is outside the build envelope. The host is always the account's own API address, which
// answers signed requests only. A bucket's public address (*.r2.dev) can't be configured here.
import { createHash, createHmac } from "node:crypto";
import { createWriteStream, openAsBlob } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const EMPTY = createHash("sha256").digest("hex");
const TIMEOUT_MS = 10 * 60_000;
const hmac = (key, value) => createHmac("sha256", key).update(value).digest();
const NEEDED = {
  account: "SKYNET_DATA_COPY_ACCOUNT",
  bucket: "SKYNET_DATA_COPY_BUCKET",
  keyId: "SKYNET_DATA_COPY_KEY_ID",
  keySecret: "SKYNET_DATA_COPY_KEY_SECRET",
  passphrase: "SKYNET_DATA_COPY_PASSPHRASE",
};

/** The settings, or the one reason there are none: a half-filled or weak set stays off. */
export function copyConfig(env) {
  const missing = Object.values(NEEDED).filter((name) => !env[name]);
  if (missing.length === 5) return { reason: "not set up" };
  if (missing.length > 0) return { reason: `missing ${missing.join(", ")}` };
  const config = Object.fromEntries(Object.entries(NEEDED).map(([k, name]) => [k, env[name]]));
  if (!/^[0-9a-f]{32}$/.test(config.account)) {
    return { reason: `${NEEDED.account} is not a Cloudflare account id` };
  }
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(config.bucket)) {
    return { reason: `${NEEDED.bucket} is not a bucket name` };
  }
  if (config.passphrase.length < 24) {
    return { reason: `${NEEDED.passphrase} is shorter than 24 characters` };
  }
  return { config };
}

/** The Authorization header for one request: AWS Signature Version 4, header form. */
export function authorization({ method, url, headers, keyId, keySecret, region, service }) {
  const names = Object.keys(headers).sort();
  const signed = names.join(";");
  const { "x-amz-date": at, "x-amz-content-sha256": payload } = headers;
  const canonical = [
    method,
    url.pathname,
    "",
    ...names.map((n) => `${n}:${headers[n]}`),
    "",
    signed,
    payload,
  ].join("\n");
  const scope = `${at.slice(0, 8)}/${region}/${service}/aws4_request`;
  const digest = createHash("sha256").update(canonical).digest("hex");
  const dayKey = hmac(`AWS4${keySecret}`, at.slice(0, 8));
  const key = [region, service, "aws4_request"].reduce((k, part) => hmac(k, part), dayKey);
  const signature = hmac(key, `AWS4-HMAC-SHA256\n${at}\n${scope}\n${digest}`).toString("hex");
  return `AWS4-HMAC-SHA256 Credential=${keyId}/${scope},SignedHeaders=${signed},Signature=${signature}`;
}

/** put / head / get for one private bucket. `fetch` and `now` are seams for the spec. */
export function r2(config, { fetch = globalThis.fetch, now = () => new Date() } = {}) {
  const host = `${config.account}.r2.cloudflarestorage.com`;
  const call = async (method, name, { headers = {}, payload = EMPTY, body } = {}) => {
    const url = new URL(`https://${host}/${config.bucket}/${name}`);
    const signed = {
      ...headers,
      host,
      "x-amz-content-sha256": payload,
      "x-amz-date": now().toISOString().replace(/[-:]|\.\d+/g, ""),
    };
    const auth = authorization({
      method,
      url,
      headers: signed,
      keyId: config.keyId,
      keySecret: config.keySecret,
      region: "auto",
      service: "s3",
    });
    const { host: _host, ...sent } = signed; // fetch writes Host itself
    return fetch(url, {
      method,
      headers: { ...sent, authorization: auth },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  };
  const refused = (what, res) => new Error(`storage refused to ${what}: ${res.status}`);
  return {
    /** Upload `file`. Its hash is signed, so storage itself rejects an upload damaged on the way. */
    async put(name, file, { sha256, day }) {
      const body = await openAsBlob(file);
      const headers = { "x-amz-meta-day": day };
      const res = await call("PUT", name, { headers, payload: sha256, body });
      if (!res.ok) throw refused("save the copy", res);
    },
    /** The day a stored copy was made, or undefined when there is none under that name. */
    async dayOf(name) {
      const res = await call("HEAD", name);
      if (res.status === 404) return undefined;
      if (!res.ok) throw refused("answer", res);
      return res.headers.get("x-amz-meta-day") ?? undefined;
    },
    async get(name, file) {
      const res = await call("GET", name);
      if (!res.ok || !res.body) throw refused("return the copy", res);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(file, { mode: 0o600 }));
    },
  };
}
