// ============================================================
// skill-loader/src/SkillFormatter.ts — Skill → System Prompt 格式化
// ============================================================
// 把加载好的 Skill 数组格式化为一段可以追加到 System Prompt 的文本。
// ============================================================

import type { Skill } from './types.js';

/**
 * 将 Skill 数组格式化为可追加到 System Prompt 的文本
 *
 * 输出格式：
 * ```
 * ## 可用技能 (Skills)
 *
 * ### skill-name
 * *skill-description*
 *
 * skill body content...
 * ```
 */
export function formatSkillsForPrompt(skills: Skill[]): string {
  if (skills.length === 0) return '';

  const sections = skills.map(skill => {
    const parts = [
      `### ${skill.frontmatter.name}`,
    ];

    if (skill.frontmatter.description) {
      parts.push(`*${skill.frontmatter.description}*`);
    }

    parts.push('');
    parts.push(skill.body);

    return parts.join('\n');
  });

  return '\n\n---\n\n## 可用技能 (Skills)\n\n' + sections.join('\n\n---\n\n');
}
