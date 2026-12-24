import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.resolve(here, "../src/index.js");
const source = await readFile(workerPath, "utf8");
const executable = source
  .split(/\r?\n/)
  .filter(line => !line.replace(/^\uFEFF/, "").trimStart().startsWith("import "))
  .join("\n")
  .replace("export default {", "globalThis.__worker = {");
if (executable === source) throw new Error("Could not locate Worker module export");

const FIXED_NOW = Date.UTC(2026, 11, 13, 12, 0, 0);
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [FIXED_NOW])); }
  static now() { return FIXED_NOW; }
}
const context = vm.createContext({ Date: FixedDate, console, URL });
new vm.Script(
  executable + "\nglobalThis.__test = { feedFreshness, isNewsworthyFeedItem, isTournamentLead, cleanDiscoveryText, newsTitleSimilarity, hasFutureEventDate, isGoogleNewsFeedUrl, feedRetryDelayMs, selectGoogleNewsSources, classifySourceReliability, OFFICIAL_SOURCES };",
  { filename: "src/index.js" }
).runInContext(context);
const { feedFreshness, isNewsworthyFeedItem, isTournamentLead, cleanDiscoveryText, newsTitleSimilarity, hasFutureEventDate, isGoogleNewsFeedUrl, feedRetryDelayMs, selectGoogleNewsSources, classifySourceReliability, OFFICIAL_SOURCES } = context.__test;
function assertFreshness(actual, keep, reason) {
  assert.equal(actual.keep, keep);
  assert.equal(actual.reason, reason);
}
const isoDaysAgo = days => new Date(FIXED_NOW - days * 86400000).toISOString();

test("feed freshness accepts a story inside the 30-day window", () => {
  assertFreshness(feedFreshness({ title: "Patch notes", publishedAt: isoDaysAgo(29) }), true, "recent");
});

test("feed freshness accepts the exact 30-day boundary", () => {
  assert.equal(feedFreshness({ title: "Patch notes", publishedAt: isoDaysAgo(30) }).keep, true);
});

test("feed freshness rejects ordinary news older than 30 days", () => {
  assertFreshness(feedFreshness({ title: "Old patch notes", publishedAt: isoDaysAgo(31) }), false, "stale_news");
});

test("feed freshness rejects missing and invalid publication timestamps", () => {
  assert.equal(feedFreshness({ title: "Undated news" }).reason, "missing_or_invalid_publish_date");
  assert.equal(feedFreshness({ title: "Invalid date", publishedAt: "not-a-date" }).keep, false);
});

test("feed freshness rejects publication timestamps more than one day in the future", () => {
  const future = new Date(FIXED_NOW + 2 * 86400000).toISOString();
  assertFreshness(feedFreshness({ title: "Future-dated story", publishedAt: future }), false, "publish_date_in_future");
});

test("older tournament announcement remains relevant when its event date is in the future", () => {
  const item = {
    title: "Free Fire Championship registration",
    description: "The tournament begins on December 20, 2026.",
    publishedAt: isoDaysAgo(45)
  };
  assertFreshness(feedFreshness(item), true, "upcoming_tournament_announcement");
});

test("old tournament story without a confirmed future date is rejected", () => {
  const item = {
    title: "Free Fire Championship highlights",
    description: "A recap of the tournament.",
    publishedAt: isoDaysAgo(45)
  };
  assert.equal(feedFreshness(item).reason, "stale_news");
});

test("tournament dates beyond the 180-day lookahead do not keep stale stories", () => {
  const item = {
    title: "Free Fire tournament registration",
    description: "The tournament begins on June 30, 2027.",
    publishedAt: isoDaysAgo(45)
  };
  assert.equal(feedFreshness(item).keep, false);
});

test("YouTube routine vlog and reaction formats are filtered even with esports keywords", () => {
  assert.equal(isNewsworthyFeedItem(
    { title: "Weekly vlog: FFWS team practice and reaction" },
    { source_type: "youtube_rss", id: 1, source_name: "Official channel" }
  ), false);
});

test("official seasonal teaser from configured official source is retained", () => {
  assert.equal(isNewsworthyFeedItem(
    { title: "Something big is coming — Winterlands", description: "Watch the event teaser." },
    { source_type: "youtube_rss", id: 2, source_name: "Free Fire Global" }
  ), true);
});

test("high-value esports news is retained while generic Shorts are filtered", () => {
  assert.equal(isNewsworthyFeedItem(
    { title: "Free Fire esports tournament registration opens" },
    { source_type: "youtube_rss", id: 99, source_name: "Community channel" }
  ), true);
  assert.equal(isNewsworthyFeedItem(
    { title: "Best moments #shorts one tap headshot montage" },
    { source_type: "youtube_rss", id: 99, source_name: "Community channel" }
  ), false);
});

test("non-YouTube RSS sources are not subjected to YouTube format filtering", () => {
  assert.equal(isNewsworthyFeedItem(
    { title: "Free Fire update" },
    { source_type: "rss", source_name: "News publisher" }
  ), true);
});

test("date-specific recurring headlines are not merged", () => {
  assert.equal(newsTitleSimilarity(
    "Free Fire redeem codes December 12",
    "Free Fire redeem codes December 13"
  ), 0);
});

test("different seasonal tournament editions are not merged", () => {
  assert.equal(newsTitleSimilarity(
    "Free Fire Asia Invitational Summer",
    "Free Fire Asia Invitational Winter"
  ), 0);
});

test("future event date helper accepts an explicit in-range date", () => {
  assert.equal(hasFutureEventDate({
    title: "Championship",
    description: "Grand finals December 20, 2026."
  }), true);
});


test("hashtags alone do not make a YouTube Short newsworthy or a tournament", () => {
  const item = { title: "Socha sabko ye fight yaad dila du 🔥 #FFWS2026" };
  const source = { source_type: "youtube_rss", id: 3, source_name: "Free Fire India Esports Official YouTube" };
  assert.equal(isNewsworthyFeedItem(item, source), false);
  assert.equal(isTournamentLead(item), false);
  assert.equal(isTournamentLead({ title: "❤️🇮🇳 #FFWS2026" }), false);
});

test("named official competition announcements remain tournament leads", () => {
  assert.equal(isTournamentLead({ title: "FFWS India 2027 Spring | Format Explainer" }), true);
  assert.equal(isTournamentLead({ title: "Free Fire Asia Invitational 2026 Summer" }), true);
  assert.equal(isTournamentLead({ title: "[EN] Campus Cup Season 2 | Grand Finals" }), true);
});

test("hashtag cleanup preserves readable words while removing hashtag-only signals", () => {
  assert.equal(cleanDiscoveryText("FFWS India 2027 #FFWS2027").includes("FFWS India 2027"), true);
  assert.equal(cleanDiscoveryText("#FFWS2027 🇮🇳").trim(), "");
});


test("Google News feed URLs are detected without matching unrelated hosts", () => {
  assert.equal(isGoogleNewsFeedUrl("https://news.google.com/rss/search?q=Free+Fire"), true);
  assert.equal(isGoogleNewsFeedUrl("https://www.google.com/search?q=Free+Fire"), false);
  assert.equal(isGoogleNewsFeedUrl("not a url"), false);
});

test("Google News retries use a slower exponential backoff and honor Retry-After", () => {
  assert.ok(feedRetryDelayMs(2, "", true) >= 2400);
  assert.ok(feedRetryDelayMs(2, "8", true) >= 8000);
  assert.ok(feedRetryDelayMs(1, "", false) < feedRetryDelayMs(1, "", true));
});


test("Google News polling selects at most two eligible feeds per cycle", () => {
  const sources = [1, 2, 3, 4, 5, 6].map(id => ({
    id,
    source_url: "https://news.google.com/rss/search?q=Free+Fire+" + id
  }));
  const selected = selectGoogleNewsSources(sources, [], FIXED_NOW, 2);
  assert.deepEqual(selected.map(source => source.id), [1, 2]);
});

test("Google News polling skips feeds still in cooldown and rotates to the next eligible feeds", () => {
  const sources = [1, 2, 3, 4, 5, 6].map(id => ({
    id,
    source_url: "https://news.google.com/rss/search?q=Free+Fire+" + id
  }));
  const states = [
    { source_id: 1, last_attempt_at: isoDaysAgo(0), cooldown_until: new Date(FIXED_NOW + 60 * 60000).toISOString() },
    { source_id: 2, last_attempt_at: isoDaysAgo(0), cooldown_until: new Date(FIXED_NOW + 60 * 60000).toISOString() }
  ];
  const selected = selectGoogleNewsSources(sources, states, FIXED_NOW, 2);
  assert.deepEqual(selected.map(source => source.id), [3, 4]);
});

test("Google News polling prioritizes the least recently attempted eligible feeds", () => {
  const sources = [1, 2, 3].map(id => ({
    id,
    source_url: "https://news.google.com/rss/search?q=Free+Fire+" + id
  }));
  const states = [
    { source_id: 1, last_attempt_at: isoDaysAgo(1), cooldown_until: isoDaysAgo(0) },
    { source_id: 2, last_attempt_at: isoDaysAgo(3), cooldown_until: isoDaysAgo(0) }
  ];
  const selected = selectGoogleNewsSources(sources, states, FIXED_NOW, 2);
  assert.deepEqual(selected.map(source => source.id), [3, 2]);
});

test("Google News polling ignores non-Google sources", () => {
  const sources = [
    { id: 1, source_url: "https://news.google.com/rss/search?q=Free+Fire" },
    { id: 2, source_url: "https://www.youtube.com/feeds/videos.xml?channel_id=abc" }
  ];
  assert.deepEqual(selectGoogleNewsSources(sources, [], FIXED_NOW, 2).map(source => source.id), [1]);
});


test("new alternative RSS sources are registered without Google News dependency", () => {
  const urls = OFFICIAL_SOURCES.map(source => source.source_url);
  assert.ok(urls.includes("https://gamingonphone.com/feed/"));
  assert.ok(urls.includes("https://www.freefiremania.com.br/feed.rss"));
});

test("alternative publishers receive explicit provenance tiers", () => {
  assert.equal(classifySourceReliability("GamingOnPhone", "https://gamingonphone.com/feed/").tier, "established_media");
  assert.equal(classifySourceReliability("Free Fire Mania", "https://www.freefiremania.com.br/feed.rss").tier, "specialist_media");
  assert.equal(classifySourceReliability("Unknown", "https://example.com/feed/").tier, "unverified");
});


test("official YouTube discovery sources cover every locked target region", () => {
  const officialFeeds = OFFICIAL_SOURCES.filter(source => source.source_type === "youtube_rss");
  for (const region of ["India", "Global", "Indonesia", "Brazil", "Thailand", "Pakistan"]) {
    assert.ok(
      officialFeeds.some(source => source.region === region),
      `Missing official YouTube source for ${region}`
    );
  }
  const expectedChannelIds = [
    "UCBT9wRDMPzL-Fp9Fw4DCIVg",
    "UCdSYreAjNBPNLowdTShVFtA",
    "UCr4ARxgElIO21GWfIraZezg",
    "UCe5H8YhDjg_441KjjS5qrAg",
    "UCPO5tvpB9FcYXnJ0VYwYSNg"
  ];
  for (const channelId of expectedChannelIds) {
    const source = officialFeeds.find(item => item.source_url.includes(channelId));
    assert.ok(source, `Missing verified official channel feed ${channelId}`);
    assert.equal(
      classifySourceReliability(source.source_name, source.source_url).tier,
      "official",
      `Official channel ${channelId} must receive official provenance`
    );
  }
  assert.equal(new Set(officialFeeds.map(source => source.source_url)).size, officialFeeds.length);
});
