---
session_id: "007-边框改为ASCII字符"
project_root: "/Users/schore/zscodes/Noochemist"
agent: "CodeBuddy"
git_branch: "main"
git_commit: "ab2f17e"
changes: 无
---

# 边框改为 ASCII 字符

- **时间**：2027-01-01T20:33:00
- **模型**：GLM-5.3-Flash（CodeBuddy）
- **耗时**：00:05:00

### 用户输入

"表格的竖线发生错位，能修正吗？（附截图）"

### 模型输出

- 定位错位原因：`│`/`┼`/`─` 等 box-drawing 制表符在用户终端字体中按整行（单元格）高度绘制并贯通上下，而普通文字只占行高中部，导致竖线视觉上浮在文字上方、与横线交点错位。
- 修复：`print_status()` 边框全部改用 ASCII 字符（`|` 分列、`+` 交叉、`-` 横线），与文字同基线渲染，任何字体都不会错位；并留注释说明原因。
- 实测 `-s` 输出正常，边框与文字对齐。

### 改动文件

- `.agents/skills/noochemist-pages/scripts/auto_pages.py`

### 验证结果

- `-s` 实测通过，表格边框与文字基线一致，无错位。

### 遗留问题

- 需用户在真实终端确认视觉效果。

### 下一步

- 用户确认后可将脚本改动提交入库。
