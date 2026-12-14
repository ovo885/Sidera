# Sidera

Sidera 是面向课题组的科研文献工作台。Windows 桌面版支持检索文献、浏览科研星图、并排阅读 PDF、保存原文证据、比较实验条件和导出组会简报。

[在线体验两篇教学论文的引用回查](https://sidera-research-demo.deed.page/)

## Windows 版本

本次归档对应 2026 年 12 月 14 日构建的 `0.22.0-beta.4` Windows x64 候选版 `candidate-20261214-172901`。

| Release 附件 | 内容 |
| --- | --- |
| `Sidera-lifecycle-lite-x64-setup.exe` | 从空库或自己的文献开始使用 |
| `Sidera-lifecycle-full-x64-setup.exe` | 包含预置文献库、热点和扫描页 OCR 模型 |
| `SHA256SUMS.txt` | 核对两个安装包下载是否完整 |

## 源码

`src/` 是 React 与 TypeScript 前端，`src-tauri/` 是 Rust 桌面应用，`workers/` 和根目录中的 Python 文件提供文献处理组件。`data/samples/` 包含教学样本，`web-demo/` 是独立的在线引用演示。

安装前端依赖并构建网页：

```sh
pnpm install --frozen-lockfile
pnpm run build
```

在 Windows 上开发桌面版需要 Rust、MSVC C++ 构建工具和 WebView2。安装项目依赖后，可通过 `pnpm run tauri:dev` 启动。构建与交付版相同的完整安装包还需要预置数据库、模型和运行时资源。桌面前端单独运行时，原生文件、数据库和机构认证功能需由桌面程序提供。

本地运行独立教学示例：

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory web-demo
```

然后在浏览器中打开 `http://127.0.0.1:8000/`。

## 项目来源

项目基于 [SZYWAH/research-hotspots-desktop](https://github.com/SZYWAH/research-hotspots-desktop)。本次桌面构建使用原开发仓库提交 `f6059944c8fda9ddf4d2cc85a7a38d07d40c500d`。`web-demo/` 保存单独发布的两篇教学论文及其交互网页。
