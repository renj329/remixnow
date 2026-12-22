# RemixNow

[打开网站](https://renj329.github.io/remixnow/)

静态页面位于 `docs/`。在本地使用支持 HTTP Range 的静态文件服务器预览，以便测试视频拖动和跳转。GitHub Pages 自动发布 main 分支的 docs 目录。

## 设计同步

项目中的页面修改同时维护设计稿和实现。手工修改 Figma 或 GitHub 后，需要执行一次双端同步。仓库没有常驻的 Figma 监听器。

1. 在项目指定的 Figma 文件中，通过 Figma MCP 执行 `tools/figma-snapshot.js`，把结果保存为本地 JSON 文件。
2. 在已安装 Playwright 和 Chrome 的环境执行 `node tools/compare.mjs 快照路径`。传入第二个参数可以检查线上网址。
3. 核对脚本报告的差异，再检查图片、文字换行、交互和移动端。脚本按 1920px 桌面宽度比对各区块，位置与高度允许 2px 舍入误差。文案检查忽略空白和装饰性对号。
