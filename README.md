# BMLR — 根目录 Markdown 内容语料工程

本仓库用于存放并维护根目录下的 500 份中文 Markdown 内容文档（文件名为 `2026<栏目>：<主题>-<来源>.md` 形式，另有 2 份缺少年份前缀的例外文件）。Milestone 1 起为这批静态内容建立可复现的工程化盘点、校验与测试入口。

> 注意：根目录 Markdown 是既有的原始语料资产，本阶段**不修改、不删除、不重命名**任何内容文件；所有工具仅读取文件并生成派生清单。

## 目录结构

| 路径 | 用途 |
| --- | --- |
| `*.md`（根目录） | 原始内容语料，仅作只读扫描对象 |
| `config/content-manifest.json` | 由脚本生成的机器可读清单（含文件元数据、SHA-256、分组统计与告警） |
| `scripts/build-manifest.mjs` | CLI 入口：生成或校验清单 |
| `scripts/lib/manifest-core.mjs` | 纯函数核心：文件名解析、扫描、统计、校验与原子写入 |
| `test/` | 基于 `node:test` 的单元测试 |
| `Makefile` | 传统构建入口（`make manifest` / `make check` 等） |
| `package.json` | 跨平台 npm 脚本入口（无需 `make`） |
| `.editorconfig` / `.gitignore` | 编辑器与版本控制基础约定 |

## 运行命令

需要 Node.js >= 22（无第三方依赖）。在仓库根目录执行：

```bash
# 重新生成 config/content-manifest.json
npm run manifest
# 或：node scripts/build-manifest.mjs

# 校验清单与磁盘内容是否一致（不写文件，漂移时退出码 1）
npm run check:manifest
# 或：node scripts/build-manifest.mjs --check

# 运行全部单元测试
npm test
# 或：node --test test/*.test.mjs

# 测试 + 清单校验
npm run check
```

若环境安装了 `make`，也可以使用：

```bash
make manifest
make check-manifest
make test
make check
```

CLI 额外支持 `--root <dir>`、`--out <file>` 与 `-h/--help`，便于在临时目录上做隔离测试。

## 清单格式

`config/content-manifest.json` 的 `schemaVersion` 为 `1`，字段包括：

- `counts`：`totalFiles`、`years`、`columns`、`publishers`、`unparsedFilenames`
- `byYear` / `byColumn` / `byPublisher`：按文件名解析出的分组计数
- `warnings`：文件名解析异常，逐条给出文件名与原因
- `entries[]`：`path`、`name`、`year`、`column`、`topic`、`publisher`、`sizeBytes`、`sha256`

文件名按 `[<年份>]<栏目>：<主题>-<来源>.md` 解析；含多个连字符的主题以**最后一个**连字符分隔来源。解析失败不会中断扫描，而是记入 `warnings` 并将对应字段置为 `null`。清单写入采用 `.tmp` + 原子重命名，避免半成品文件。

