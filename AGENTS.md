# RemixNow 双端维护

用户要求后续每次页面改动都同步更新 Figma 和网站。默认在同一任务中完成两端修改、验证和 GitHub Pages 发布。用户当次另有要求时，按当次要求处理。

- 本地 .figma-local.json 保存 Figma 文件标识、画板、组件库和上一次通过检查的快照。不要把该文件、私有链接或授权信息提交到公开仓库。
- 设计目标为 Page 1 上的 RemixNow · Website / Desktop 1920，节点 38:109。组件在 38:660。保留 FaceNow 参考页和原有标志。使用 Figma 插件更新现有节点，保留可编辑文本、实例与变量。
- 网站入口为 docs/index.html，样式和交互分别在 docs/style.css、docs/app.js。GitHub Pages 从 main 的 /docs 目录发布到 https://renj329.github.io/remixnow/ 。
- 开始前检查 Git 状态和 Figma 当前版本。通过 Figma 的 use_figma 执行 tools/figma-snapshot.js 的内容，将返回的 JSON 暂存为独立文件。将新快照与本地基准和网页对照，保留用户已经在任一端所做的调整。遇到双方都已修改的同一内容时，以用户最新指示为准，避免覆盖无关编辑。
- 从任一端发起的文案、配色、间距、素材和版式改动都要同步到另一端。网站的动态视频以对应封面和控件在 Figma 中表达。播放器内部性能调整等没有可见影响的改动，验证设计仍一致即可。
- 桌面参考宽度为 1920，内容宽度为 1360。检查桌面和移动端的实际显示、媒体切换、拖动、导航与 FAQ。对照 Figma 截图确认素材与版式。
- 使用 Playwright 和 Chrome 执行 `node tools/compare.mjs 快照路径`，可在最后加上线上网址检查已发布页面。该脚本检查桌面区块顺序、文字、纵向位置、高度和品牌颜色。更新结构或增删区块时同步更新检查脚本。检查通过后将快照内容合入 .figma-local.json，保留本地连接字段。
- 仅提交任务相关文件。推送后验证 Pages 构建和正式网址，交付时提供 Figma 与网站链接。任何一端受阻时明确说明差异。
