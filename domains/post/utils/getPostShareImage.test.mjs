import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const root = new URL('../../../', import.meta.url);
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    nextResolve(
      specifier.startsWith('@/') ? new URL(`${specifier.slice(2)}.ts`, root).href : specifier,
      context
    ),
});

const { getPostShareImage } = await import('./getPostShareImage.ts');
const { PROFILE_SHARE_IMAGE } = await import('../../../lib/site.ts');

const post = {
  title: 'Getting Things Done',
  slug: '책 이름/#?',
  createdAt: '2026-10-06',
};

test('cover images take priority without fabricated dimensions or altered signed URLs', () => {
  const coverImage = 'https://example.com/book.jpg?signature=original';
  assert.deepEqual(getPostShareImage({ ...post, coverImage }), {
    url: coverImage,
    alt: 'Getting Things Done 대표 이미지',
  });
});

test('posts without a cover use the profile photo', () => {
  assert.equal(getPostShareImage(post), PROFILE_SHARE_IMAGE);
  assert.equal(getPostShareImage({ ...post, coverImage: '' }), PROFILE_SHARE_IMAGE);
});
