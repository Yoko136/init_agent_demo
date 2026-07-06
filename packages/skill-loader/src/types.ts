// ============================================================
// skill-loader/src/types.ts — Skill 相关类型定义
// ============================================================

/** SKILL.md 的 frontmatter 字段 */
export interface SkillFrontmatter {
  /** 技能名称（唯一标识） */
  name: string;
  /** 技能描述（什么时候触发，做什么） */
  description: string;
}

/** 一个已加载的 Skill */
export interface Skill {
  /** 解析后的 frontmatter */
  frontmatter: SkillFrontmatter;
  /** SKILL.md 的正文（frontmatter 之后的部分） */
  body: string;
  /** SKILL.md 文件的绝对路径 */
  filePath: string;
}

export interface SkillLoaderOptions {
  /** 所有 skill 正文总字符数上限，超出时警告（默认 10000） */
  maxTotalChars?: number;
}
