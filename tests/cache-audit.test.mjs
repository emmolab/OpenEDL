import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("refresh validates the cache and audit searches keep lifetime totals and attribution", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "openedl-cache-test-"));
  const previousDatabasePath = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = join(directory, "openedl.sqlite");
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "cloudflare:workers") {
        return {
          url: new URL("../platform/node-cloudflare-workers.ts", import.meta.url).href,
          shortCircuit: true,
        };
      }
      if (context.parentURL?.endsWith("/db/core.ts") && specifier.startsWith("../lib/")) {
        return nextResolve(specifier + ".ts", context);
      }
      return nextResolve(specifier, context);
    },
  });
  t.after(async () => {
    hooks.deregister();
    if (previousDatabasePath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDatabasePath;
    await rm(directory, { recursive: true, force: true });
  });
  const {
    createSource, getBlockAudit, getDashboard, getD1, refreshList, refreshSource, updateRemoteSource,
  } = await import("../db/core.ts");
  const initial = await getBlockAudit({});
  const listId = initial.lists.find((list) => list.type === "domain").id;
  assert.equal(initial.allTimeBlockedCount, 5);
  const settings = {
    name: "Test feed",
    url: "https://example.com/feed",
    kind: "remote",
    type: "domain",
    format: "text",
    role: "include",
    apiAuthType: "none",
    refreshIntervalMinutes: 60,
  };
  const sourceId = await createSource({ ...settings, listId });

  const responses = [
    new Response("one.example\ntwo.example", {
      headers: {
        etag: '"first"',
        "last-modified": "Sun, 01 Nov 2026 00:00:00 GMT",
      },
    }),
    new Response(null, { status: 304 }),
    new Response("two.example\none.example\n# same entries"),
    new Response("three.example"),
  ];
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url: url.href, headers: new Headers(options.headers) });
    return responses.shift();
  });

  assert.equal((await refreshSource(sourceId)).entryCount, 2);
  const audit = await getBlockAudit({ listId, query: "ONE.EXAMPLE" });
  assert.equal(audit.activeCount, 2);
  assert.equal(audit.allTimeBlockedCount, 7);
  assert.equal(audit.events.length, 1);
  assert.deepEqual(audit.active[0].sourceNames, ["Test feed"]);

  // A cache hit must never write the cached payload, even with a 200 response.
  const database = getD1();
  await database.exec(`
    CREATE TRIGGER test_cache_rewrite
    BEFORE UPDATE OF cached_entries ON sources
    BEGIN SELECT RAISE(ABORT, 'Unnecessary cache rewrite'); END;
    CREATE TRIGGER test_lifetime_rebuild
    BEFORE INSERT ON lifetime_blocked_entries
    BEGIN SELECT RAISE(ABORT, 'Unnecessary lifetime backfill'); END;
  `);
  assert.equal((await refreshSource(sourceId)).entryCount, 2);
  assert.equal(requests[1].headers.get("if-none-match"), '"first"');
  assert.equal(requests[1].headers.get("if-modified-since"), "Sun, 01 Nov 2026 00:00:00 GMT");
  assert.equal((await refreshList(listId)).ok, true);
  assert.equal((await getBlockAudit({ listId })).events.length, 2);

  const dashboard = (await getDashboard(1)).lists.find((list) => list.id === listId);
  assert.deepEqual(dashboard.entries, ["one.example"]);
  assert.equal(dashboard.entryCount, 2);

  await database.exec("DROP TRIGGER test_cache_rewrite; DROP TRIGGER test_lifetime_rebuild");
  await updateRemoteSource(sourceId, { ...settings, url: "https://example.com/other" });
  assert.equal((await refreshSource(sourceId)).entryCount, 1);
  assert.equal(requests[3].headers.has("if-none-match"), false);
  const final = await getBlockAudit({ listId, query: "one.example" });
  assert.equal(final.activeCount, 1);
  assert.equal(final.allTimeBlockedCount, 8);
  assert.deepEqual(final.active, []);
  assert.deepEqual(final.events.map((event) => event.action), ["unblocked", "blocked"]);
});
