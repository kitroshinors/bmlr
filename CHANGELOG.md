# Changelog

All notable changes to this project will be documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning is milestone-based while the corpus tooling is pre-1.0.

## [Unreleased]

## [0.1.0] - 2026-10-23

### Added
- 基线盘点：对根目录 500 份 Markdown 语料建立机器可读清单 `config/content-manifest.json`（schemaVersion 1），包含文件名分段、字节大小、SHA-256、分组统计与 2 条解析告警。
- 工程脚手架：`.gitignore`、`.editorconfig`、`Makefile`、`package.json`，提供 `manifest` / `check-manifest` / `test` / `check` 统一入口。
- 清单工具：`scripts/build-manifest.mjs`（CLI，支持 `--root`、`--out`、`--check`、`--help`）与 `scripts/lib/manifest-core.mjs`（文件名解析、只读扫描、聚合统计、漂移校验、原子写入）。
- 单元测试：`test/manifest-core.test.mjs` 与 `test/build-manifest-cli.test.mjs`，覆盖文件名解析边界、目录/符号链接过滤、错误分类、JSON 往返、清单漂移检测与 CLI 退出码（共 15 用例）。
- 文档：初始化 `README.md`（目录用途、运行命令、清单格式与后续重构约定）与 `CHANGELOG.md`。

### Notes
- 根目录原始 Markdown 文档保持未修改状态；2 份缺少年份前缀的文件名通过告警记录，不阻断扫描。
- 当前环境未安装 `make`，所有检查均通过 `npm run` / `node` 命令验证。
