import { InMemoryKeyedStore } from "../../src/storage/in-memory-keyed-store.js";

interface Note {
  owner?: string;
  text: string;
}

const makeStore = () => new InMemoryKeyedStore<Note>((n) => n.owner);

describe("InMemoryKeyedStore", () => {
  describe("when nothing has been appended", () => {
    it("lists an empty array", async () => {
      expect(await makeStore().list()).toEqual([]);
    });

    it("lists an empty array for a key too", async () => {
      expect(await makeStore().list("ada")).toEqual([]);
    });

    it("has no latest entry for any key", async () => {
      expect(await makeStore().latest("ada")).toBeUndefined();
    });
  });

  describe("when entries are appended", () => {
    it("lists every entry in append order when no key is given", async () => {
      const store = makeStore();
      await store.append({ owner: "ada", text: "one" });
      await store.append({ owner: "bo", text: "two" });
      await store.append({ owner: "ada", text: "three" });

      expect((await store.list()).map((n) => n.text)).toEqual(["one", "two", "three"]);
    });

    it("lists only the entries whose key matches, preserving order", async () => {
      const store = makeStore();
      await store.append({ owner: "ada", text: "one" });
      await store.append({ owner: "bo", text: "two" });
      await store.append({ owner: "ada", text: "three" });

      expect((await store.list("ada")).map((n) => n.text)).toEqual(["one", "three"]);
      expect((await store.list("bo")).map((n) => n.text)).toEqual(["two"]);
    });

    it("lists nothing for a key no entry carries", async () => {
      const store = makeStore();
      await store.append({ owner: "ada", text: "one" });

      expect(await store.list("zed")).toEqual([]);
    });

    it("never matches an entry whose key extractor returns undefined to a named key", async () => {
      const store = makeStore();
      await store.append({ text: "orphan" });
      await store.append({ owner: "ada", text: "kept" });

      expect((await store.list("ada")).map((n) => n.text)).toEqual(["kept"]);
      expect((await store.list()).map((n) => n.text)).toEqual(["orphan", "kept"]);
    });

    it("treats an empty-string key as a real key, not as 'no filter'", async () => {
      const store = makeStore();
      await store.append({ owner: "", text: "blank" });
      await store.append({ owner: "ada", text: "named" });

      expect((await store.list("")).map((n) => n.text)).toEqual(["blank"]);
    });
  });

  describe("when a caller mutates a listed array", () => {
    it("does not change what the store holds", async () => {
      const store = makeStore();
      await store.append({ owner: "ada", text: "one" });

      const listed = await store.list();
      listed.pop();

      expect(await store.list()).toHaveLength(1);
    });
  });

  describe("latest", () => {
    it("returns the most recently appended entry for the key", async () => {
      const store = makeStore();
      await store.append({ owner: "ada", text: "old" });
      await store.append({ owner: "bo", text: "other" });
      await store.append({ owner: "ada", text: "new" });

      expect(await store.latest("ada")).toEqual({ owner: "ada", text: "new" });
      expect(await store.latest("bo")).toEqual({ owner: "bo", text: "other" });
    });

    it("is undefined for a key with no entries even when other keys have some", async () => {
      const store = makeStore();
      await store.append({ owner: "ada", text: "one" });

      expect(await store.latest("zed")).toBeUndefined();
    });
  });

  describe("when two stores exist", () => {
    it("keeps their entries separate", async () => {
      const a = makeStore();
      const b = makeStore();
      await a.append({ owner: "ada", text: "only in a" });

      expect(await b.list()).toEqual([]);
    });
  });
});
