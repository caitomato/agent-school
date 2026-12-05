
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { load } from "cheerio";
import { root } from "../scripts/catalog.mjs";

const read = (path) => readFile(join(root, path), "utf8");
const github = "https://github.com/caitomato/agent-school";
const sections = ["Founder & Maintainer", "Contributors", "AI Tools & Ecosystem"];

test("contributor registry requires evidence for participating tools and tasks for pending tools", async () => {
  const registry = JSON.parse(await read(".github/AI_CONTRIBUTORS.json"));
  assert.equal(registry.repository, "caitomato/agent-school");
  assert.equal(registry.maintainer.login, "caitomato");
  const names = new Set(registry.tools.map(({ id }) => id));
  assert.equal(names.size, registry.tools.length);
  for (const tool of registry.tools) {
    assert.match(tool.github, /^https:\/\/github\.com\//);
    assert.match(tool.avatar, /^https:\/\/avatars\.githubusercontent\.com\//);
    assert.match(tool.avatarSource, /^https:\/\/api\.github\.com\//);
    if (tool.status === "contributed") {
      assert(tool.contributions.length);
      assert(tool.commitShas.length && tool.commitShas.every((sha) => /^[a-f0-9]{40}$/.test(sha)));
      if (tool.coauthor) {
        assert.match(tool.coauthor.email, /^[^\s@]+@[^\s@]+$/);
        assert(tool.coauthor.evidence && tool.coauthor.githubLogin);
      }
    } else {
      assert.equal(tool.status, "review-pending");
      assert.deepEqual(tool.commitShas, []);
      assert.deepEqual(tool.contributions, []);
      assert.equal(tool.coauthor, null);
      assert.match(tool.task, /^reviews\/ai\/[a-z-]+\.md$/);
      assert.match(await read(tool.task), /^# /);
    }
  }
});

test("both READMEs use the native contributors link and all verified avatar sources", async () => {
  const registry = JSON.parse(await read(".github/AI_CONTRIBUTORS.json"));
  for (const file of ["README.md", "README.en.md"]) {
    const contents = await read(file);
    for (const section of sections) assert(contents.includes("## " + section + "\n"));
    const $ = load(contents);
    assert($('a[href="' + registry.maintainer.github + '"] img').attr("src")?.startsWith(registry.maintainer.avatar));
    assert.equal($('a[href="' + github + '/graphs/contributors"] img').attr("src"), "https://contrib.rocks/image?repo=caitomato/agent-school");
    for (const tool of registry.tools) {
      const img = $('a[href="' + tool.website + '"] img');
      assert(img.attr("src")?.startsWith(tool.avatar), tool.id);
      assert.equal(img.attr("width"), "54");
      assert.equal(img.attr("height"), "54");
    }
  }
});
