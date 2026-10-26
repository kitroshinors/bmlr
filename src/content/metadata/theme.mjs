import { ContentError } from '../errors.mjs';

/**
 * Ordered, deterministic theme taxonomy. The first rule whose keyword appears
 * in `column` wins; `general` is the explicit fallback.
 */
export const THEME_RULES = Object.freeze([
  {
    theme: 'risk',
    label: '风险与辨析',
    keywords: ['风险', '警示', '辟谣', '揭秘', '曝光', '打假', '骗局', '防骗', '注意', '提醒'],
  },
  {
    theme: 'official',
    label: '官方与权威',
    keywords: ['官方', '权威', '正式', '正版', '法规', '通告', '公告', '授权', '认证', '公示'],
  },
  {
    theme: 'guides',
    label: '指南与教学',
    keywords: ['指南', '攻略', '教程', '技巧', '入门', '教学', '手册', '方法', '问答', '答疑', '帮助', '科普', '知识', '讲堂', '步骤', '要点', '课程', '学习'],
  },
  {
    theme: 'analysis',
    label: '解读与分析',
    keywords: ['解读', '解析', '观察', '洞察', '研判', '观点', '评论', '评测', '测评', '盘点', '汇总', '综述', '报告', '调查', '深度', '透视', '剖析', '分析', '前瞻', '总结', '复盘'],
  },
  {
    theme: 'news',
    label: '资讯与快报',
    keywords: ['快讯', '速递', '简报', '要闻', '头条', '热点', '动态', '追踪', '即时', '今日', '本周', '本月', '资讯', '播报', '实录', '晚报', '晨报', '周报', '速览', '日报', '发布', '报道'],
  },
  {
    theme: 'features',
    label: '专栏与精选',
    keywords: ['专栏', '专题', '精选', '推荐', '合集', '集锦', '清单', '榜单', '视野', '前沿', '特刊', '专访', '故事', '百科', '社风', '人文', '聚焦', '焦点'],
  },
]);

export const THEMES = Object.freeze([...THEME_RULES.map((rule) => rule.theme), 'general']);
export const DEFAULT_THEME = 'general';
export const THEME_LABELS = Object.freeze({
  ...Object.fromEntries(THEME_RULES.map((rule) => [rule.theme, rule.label])),
  general: '综合与其他',
});

/** Classify a document into a single theme slug using its column (and optional topic). */
export function classifyTheme(column, topic = '') {
  const haystack = `${column ?? ''} ${topic ?? ''}`;
  for (const rule of THEME_RULES) {
    if (rule.keywords.some((keyword) => haystack.includes(keyword))) {
      return rule.theme;
    }
  }
  return DEFAULT_THEME;
}

export function assertTheme(theme) {
  if (typeof theme !== 'string' || !THEMES.includes(theme)) {
    throw new ContentError('INVALID_THEME', `Unknown theme: ${String(theme)}`);
  }
  return theme;
}
