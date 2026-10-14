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

## 后续重构约定

1. **原始语料只读**：后续里程碑若需内容清洗、去重或结构化，须在 `scripts/` 中新增可重复运行的命令，并保留清单与校验机制；不得直接批量改写根目录 `.md`。
2. **边界校验与错误处理**：核心逻辑集中在 `scripts/lib/`，对外抛出带 `code` 的 `ManifestError`；CLI 将参数错误映射为退出码 `2`，清单漂移映射为退出码 `1`。
3. **测试先行**：每个新增模块配套 `test/*.test.mjs`，使用 `node:test` 与临时目录，保证测试不依赖具体语料内容。
4. **文档同步**：新增脚本、配置或行为变更时，同步更新本 README 与 `CHANGELOG.md`（日期采用本地日期 `YYYY-MM-DD`）。
5. **确定性输出**：清单条目按文件名排序，统计键按字符串排序，保证重复生成结果字节级一致。

## 基线盘点结果（2026-10-23）

- Markdown 文件总数：500
- 年份分布：`2026`（498 份可解析年份，2 份缺少年份前缀）
- 栏目数：461；来源数：480
- 解析告警：2 条（均为缺少年份前缀的文件名，栏目/主题/来源已成功解析）
