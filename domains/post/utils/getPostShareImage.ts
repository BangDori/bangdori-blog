import { PROFILE_SHARE_IMAGE } from '@/lib/site';
import type { Post } from '../types';

export function getPostShareImage(post: Post) {
  if (post.coverImage) {
    return { url: post.coverImage, alt: `${post.title} 대표 이미지` };
  }

  return PROFILE_SHARE_IMAGE;
}
