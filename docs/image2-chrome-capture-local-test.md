# Image2 Chrome Capture 本地测试步骤

## 1. 构建插件

```bash
npm run build:extension
```

Chrome 加载目录：

```text
<PROJECT_ROOT>/browser-extension/image2-capture/dist
```

## 2. 加载 Chrome 插件

1. 打开 `chrome://extensions`。
2. 开启开发者模式。
3. 点击「加载已解压的扩展程序」。
4. 选择上面的 `dist` 目录。
5. 复制 Chrome 显示的扩展 ID。

## 3. 注册 Native Messaging Host

如果你在源码目录里测试：

```bash
npm run install:capture-host -- 你的扩展ID --browser chrome
```

如果之前已经用脚本注册过一次，且 `browser-extension/image2-capture/dist/.image2-extension-id` 还记录着当前 ID，也可以直接执行：

```bash
npm run install:capture-host -- --browser chrome
```

检查授权和 host 状态：

```bash
npm run doctor:capture-host -- 你的扩展ID --browser chrome
```

doctor 需要看到以下关键项通过：

- `allowed_origins includes chrome-extension://你的扩展ID/`
- `host binary exists`
- `host binary is executable`
- `host binary health-check passes`

如果你使用 `Image2-Capture-Setup-v0.1.3-file-save.zip`，解压后进入 `Image2-Capture-Setup` 目录执行：

```bash
node scripts/install-chrome-capture-host.mjs 你的扩展ID
```

脚本会写入：

```text
~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.image2.capture.json
```

Host 收到采集后会写队列：

```text
~/Library/Application Support/Image2/browser-captures/pending-captures.jsonl
```

Host 也会把原图保存到本机 asset 目录，并按 SHA-256 文件名做基础去重：

```text
~/Library/Application Support/Image2/assets/browser-captures
```

## 4. 测试采集

1. 打开任意普通网页图片或可直接访问源文件的视频。
2. 普通右键应保持网页原生菜单。
3. 在图片或视频上按住 `Command + 右键` 或 `Alt + 右键`。
4. 网页右上角应显示 `正在保存到 Image2...`，成功后显示 `已保存到 Image2 灵感采集`。
5. 回到或重新打开 Image2 客户端，客户端会消费 pending 队列并导入灵感采集。

视频采集说明：

- 支持 `<video src>`、`<video><source src>`、拖拽本地视频文件，以及文本/链接里的 `.mp4`、`.webm`、`.mov`、`.m4v`、`.ogv`。
- 不支持只有 `blob:` 或加密 HLS/DASH 分片的站点直接保存视频本体；这类页面仍可用连续按两下 `Command` 框选当前画面截图。
- 视频素材导入后会在瀑布流显示播放标记，详情页可直接播放。

## 5. 测试框选截图采集

1. 打开任意网页，建议包含普通图片和正在播放的视频。
2. 连续按两下 `Command`。
3. 页面出现半透明遮罩后，用鼠标拖拽选择截图区域。
4. 松开鼠标后，网页右上角应显示 `正在保存截图到 Image2...`，成功后显示 `已保存截图到 Image2 灵感采集`。
5. 进入 Image2 客户端的灵感采集库，确认新增素材是框选区域截图。

补充验证：

- `Esc` 可以取消框选。
- 小于 12px 的选区会提示 `截图区域太小`，不会保存。
- 截图里不应包含 Image2 的右侧采集角标、截图遮罩或 toast。

## 6. Popup 授权信息

点击浏览器工具栏里的 Image2 Capture 图标，popup 应显示：

- 当前扩展 ID。
- `npm run install:capture-host -- 当前扩展ID --browser chrome` 修复命令。
- 四种采集方式：`Command + 右键`、`Alt + 右键`、拖到右侧角标、连续按两下 `Command` 框选截图。

## 当前限制

- Native host 会随 Tauri 安装包打进 app resources；Chrome Native Messaging manifest 仍需要按扩展 ID 注册一次。
- Native host 已经下载/保存原始素材到本机 asset 目录，并把 `localPath`、`sha256`、`mimeType`、`byteSize` 写入 pending 队列。
- 客户端会消费 pending 队列并导入到当前内存状态；后续还需要接入正式数据库持久化。
- Hash 去重已覆盖本机文件复用和同批队列导入去重；跨重启的资产库级去重需要等数据库接入后完成。
