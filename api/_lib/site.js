'use strict';
// Everything about this one website that the admin needs to know.

module.exports = Object.freeze({
  repository: 'Seanfo2332/worldbest500',
  branch: 'master',
  userAgent: 'worldbest500-admin',
  // The website's folder inside the repository ('' when the repository is the website).
  projectDirectory: '',
  // Where article photos are stored in that folder. Visitors always see them under /images/insights/.
  imageDirectory: 'public/images/insights',
  // The one file the public pages read, written at every build.
  published: { file: 'src/data/published-insights.json', global: null },
  articleUrl: (slug) => `/insights/${slug}`,
  category: '企业聚焦',
  // The cover stories (src/data/cover-stories.ts) also live under /insights/, so a new article may not take them.
  // The 4 insights that used to be written into the code are /admin records since 2026-12-09.
  builtinSlugs: ['apple-ecosystem-moat', 'saudi-aramco-low-carbon', 'tsmc-supply-chain'],
  limits: { title: 120, summary: 200, metaTitle: 80, metaDescription: 200, content: 60000 },
  summaryPreview: { characters: 80, wholeWords: false },
  suggestions: {
    limits: { summary: 100, metaTitle: 60, metaDescription: 160 },
    system: [
      '你是「寰球 500」中文网站的编辑助手，使用简体中文。根据给定的文章，只使用文章里已经有的信息，写出下面四项：',
      'summary：一句话摘要，不超过 50 个字。',
      'metaTitle：搜索结果里显示的标题，不超过 30 个字。',
      'metaDescription：搜索结果里显示的描述，不超过 90 个字。',
      'slug：用 3 到 6 个英文单词概括主题，全部小写，用连字符连接。',
      '不要添加文章里没有的事实、数字、头衔、奖项或评价，不要夸大，不要使用营销口号。',
      '只输出一个 JSON 对象，键名必须是 summary、metaTitle、metaDescription、slug，不要输出其他文字。',
    ].join('\n'),
    request: (title, body) => `标题：${title}\n\n正文：\n${body}`,
  },
});
