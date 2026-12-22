import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  firstSentence,
  groupByDate,
  listSummary,
  loadRawPosts,
  loadSummaries,
  loadXaiPosts,
  markExcerpt,
  neighbors,
  paragraphs,
  readingText,
  shortenTitle,
  showOriginal,
} from '../src/lib/x-ai.mjs';

const POSTS_SHA = '52ae8493942728d016295bdf8fbea5d340b9e25d8edf8de03a6b53978c7ceec0';

test('posts.json stays the December 15 list of 210 posts', () => {
  const bytes = readFileSync('public/x-ai/posts.json');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), POSTS_SHA);
  const posts = JSON.parse(bytes.toString('utf8'));
  assert.equal(Array.isArray(posts), true);
  assert.equal(posts.length, 210);
});

test('every post url has a Chinese one-sentence summary', () => {
  const posts = loadRawPosts();
  const summaries = loadSummaries();
  assert.equal(Object.keys(summaries).length, 210);
  for (const post of posts) {
    assert.equal(typeof summaries[post.url], 'string');
    assert.ok(summaries[post.url].trim().length > 0);
  }
});

test('titles shorten long summaries at punctuation without rewriting', () => {
  const summaries = loadSummaries();
  for (const summary of Object.values(summaries)) {
    const title = shortenTitle(summary);
    assert.ok(title.length > 0);
    const core = title.endsWith('…') ? title.slice(0, -1) : title;
    assert.equal(summary.startsWith(core), true);
    if (summary.length <= 64) assert.equal(title, summary);
  }
  assert.equal(shortenTitle('分享面向小团队的 8 个混合式 agentic workflow 示例。'), '分享面向小团队的 8 个混合式 agentic workflow 示例。');
  assert.equal(firstSentence('今天很好。后面还有。'), '今天很好。');
});

test('directory rows use Chinese reading text and keep excerpt marks honest', () => {
  const posts = loadXaiPosts();
  assert.equal(posts.length, 210);
  assert.equal(posts[0].date >= posts.at(-1).date, true);
  const groups = groupByDate(posts);
  assert.equal(groups[0].key >= groups.at(-1).key, true);
  for (const post of posts) {
    const reading = readingText(post);
    assert.ok(reading.length > 0);
    assert.equal(post.listSummary, listSummary(post));
    if (post.lang === 'zh') {
      assert.equal(reading, post.original.trim());
      assert.equal(showOriginal(post), false);
    } else if (post.translation_zh) {
      assert.equal(reading, post.translation_zh.trim());
      assert.equal(showOriginal(post), true);
    }
    if (post.excerpted && (reading.includes('（节选）') || post.original.includes('（节选）'))) {
      assert.equal(markExcerpt(post), false);
    }
    assert.ok(paragraphs(reading).length >= 1);
  }
});

test('reading pages use the same shortened title as the list row', () => {
  const source = readFileSync('src/pages/x-ai/[id].astro', 'utf8');
  assert.match(source, /<h1>\{post\.title\}<\/h1>/);
  assert.doesNotMatch(source, /summaryLine/);
  const posts = loadXaiPosts();
  const summaries = loadSummaries();
  for (const post of posts) {
    assert.equal(post.title, shortenTitle(summaries[post.url]));
  }
});

test('previous and next stay defined at both ends of the list', () => {
  const posts = loadXaiPosts();
  const newest = neighbors(posts, posts[0].id);
  const oldest = neighbors(posts, posts.at(-1).id);
  assert.equal(newest.next, null);
  assert.equal(newest.prev.id, posts[1].id);
  assert.equal(oldest.prev, null);
  assert.equal(oldest.next.id, posts.at(-2).id);
});
