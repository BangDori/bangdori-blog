export const SITE = {
  name: '강병준 블로그',
  description:
    'Product Engineer 강병준이 기술을 만나며 생긴 질문과 시도, 실패에서 배운 것을 기록하는 블로그입니다.',
  url: 'https://www.bangdori.kr',
  language: 'ko',
  locale: 'ko_KR',
  author: {
    name: '강병준',
    jobTitle: 'Product Engineer',
    sameAs: [
      'https://github.com/bangdori',
      'https://www.linkedin.com/in/bangdori/',
      'https://x.com/bangdorii',
    ],
  },
} as const;

export const SITE_URL = SITE.url;

/** 글 상세를 뺀 페이지가 함께 쓰는 공유 이미지입니다. app/opengraph-image.tsx가 그립니다. */
export const DEFAULT_SHARE_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: SITE.name,
} as const;

/** 커버가 없는 글의 공유 이미지입니다. */
export const PROFILE_SHARE_IMAGE = {
  url: '/profile-og.jpg',
  width: 1200,
  height: 1200,
  alt: `${SITE.author.name} 프로필 사진`,
} as const;

/** 사이트 상대 경로를 canonical 절대 URL로 변환합니다. */
export function absoluteUrl(path: string = '/'): string {
  return new URL(path, `${SITE_URL}/`).toString();
}
