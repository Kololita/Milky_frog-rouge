# 奶蛙 v0.8.1 校园演示版

[网页试玩](https://naiwa-acg.pages.dev/) · [下载 Windows x64 安装包、静态站点和 SHA256SUMS](https://github.com/Kololita/Milky_frog-rouge/releases/tag/v0.8.1-campus.1)

两个版本都保留单人和同机双人。设置页可直接重玩教学，存在进行中的远征时会先确认。需要开发者模式时按 Esc 下方的反引号键（中文输入法下的 ·）。

## 两台电脑联机

1. 双方安装本页同一版 EXE，接入允许设备互访的局域网。
2. 房主打开「双人远征 · 局域网」，创建房间并复制直连邀请码。
3. 队友在游戏的加入框粘贴完整 NW1- 邀请码。两人选好相同进阶和模式后确认。
4. 只向队友分享邀请码。校园网若启用了客户端隔离，直连也可能失败。可换用允许互访的同一热点。Windows 防火墙按需允许游戏在可信专用网络通信。

## 构建

在仓库根目录使用 Node.js 22.12 或更高版本，先运行 npm ci。

- npm run build:campus 生成 output/campus-site，部署目录内容到静态站点根目录。保留原始资源，隐藏局域网入口。用 HTTP 或 HTTPS 访问。
- npm run package:win 在 Windows 上生成 release/0.8.1 下的安装程序。桌面端保留局域网服务，优先使用 5227，端口已占用时使用 5226。
- npm run verify 检查战斗与游戏逻辑。

发布附件放在 GitHub 预发布页，避免将安装包和整套重复资源写入 Git 历史。
