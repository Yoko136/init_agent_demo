// ============================================================
// skill-loader/src/SkillLoader.ts — Skill 加载器
// ============================================================
// 递归扫描 skills 目录，找到每个子目录下的 SKILL.md，
// 用 gray-matter 解析 frontmatter + body，返回 Skill 数组。
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type { Skill, SkillLoaderOptions } from './types.js';

/** 轻量日志（skill-loader 不依赖 @agent/core，自建） */
function log(level: string, tag: string, msg: string) {
  const ts = new Date().toISOString();
  const line = `${ts} [${level}] [${tag}] ${msg}`;
  if (level === 'ERROR') console.error(line);
  else if (level === 'WARN') console.warn(line);
  else console.log(line);
}

export class SkillLoader {
  private skillsDir: string;
  private options: Required<SkillLoaderOptions>;

  constructor(skillsDir: string, options: SkillLoaderOptions = {}) {
    this.skillsDir = skillsDir;
    this.options = {
      maxTotalChars: options.maxTotalChars ?? 10000,
    };
  }

  /**
   * 扫描 skills 目录，加载所有 SKILL.md 文件
   */
  load(): Skill[] {
    // 1. 目录不存在 → 返回空（不是错误）
    if (!fs.existsSync(this.skillsDir)) {
      log('WARN', 'SkillLoader', `目录不存在: ${this.skillsDir}，跳过加载`);
      return [];
    }

    if (!fs.statSync(this.skillsDir).isDirectory()) {
      log('WARN', 'SkillLoader', `路径不是目录: ${this.skillsDir}，跳过加载`);
      return [];
    }

    // 2. 扫描子目录
    const entries = fs.readdirSync(this.skillsDir, { withFileTypes: true });
    const skills: Skill[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const skillMdPath = path.join(this.skillsDir, entry.name, 'SKILL.md');
      if (!fs.existsSync(skillMdPath)) {
        log('WARN', 'SkillLoader', `跳过 ${entry.name}: 缺少 SKILL.md`);
        continue;
      }

      try {
        const skill = this.parseSkillFile(skillMdPath);
        skills.push(skill);
        log('INFO', 'SkillLoader', `加载技能: ${skill.frontmatter.name} — ${skill.frontmatter.description.slice(0, 60)}`);
      } catch (error: any) {
        log('WARN', 'SkillLoader', `解析失败 ${skillMdPath}: ${error.message}`);
        // 继续加载其他 skill
      }
    }

    // 3. 检查总字符数
    const totalChars = skills.reduce((sum, s) => sum + s.body.length, 0);
    if (totalChars > this.options.maxTotalChars) {
      log('WARN', 'SkillLoader',
        `所有 Skills 正文总计 ${totalChars} 字符，超过上限 ${this.options.maxTotalChars}。` +
        `建议精简 Skills 内容以避免占用过多 token。`,
      );
    }

    return skills;
  }

  /**
   * 解析单个 SKILL.md 文件
   */
  private parseSkillFile(filePath: string): Skill {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = matter(raw);

    // name 是必须的，没有就用目录名
    const name = parsed.data.name || path.basename(path.dirname(filePath));
    const description = parsed.data.description || '';

    if (!parsed.data.description) {
      log('WARN', 'SkillLoader', `${filePath} 缺少 description，LLM 可能无法准确判断何时使用此技能`);
    }

    return {
      frontmatter: { name, description },
      body: (parsed.content || '').trim(),
      filePath,
    };
  }
}
