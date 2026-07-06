# Skills 目录

把每个技能放在独立的子文件夹中，每个文件夹必须包含一个 `SKILL.md` 文件。

## 目录结构

```
skills/
├── your-skill-name/
│   └── SKILL.md
└── another-skill/
    └── SKILL.md
```

## SKILL.md 格式

```markdown
---
name: skill-name
description: 一句话描述这个技能做什么、什么时候触发
---

## 技能正文

在这里写详细的指令、规则、示例。
LLM 会把这段内容作为 System Prompt 的一部分来遵循。
```

## 示例

参考 `customer-support/SKILL.md`。
