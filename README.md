# TRPG · 双人文字跑团玩家端

用 Codex 以个人视角参加《迷宫饭》世界的文字冒险。支持随时查设定、引导建卡、响应队友、查看检定与资源变化，以及在 Windows 上接收桌面提醒。

**[下载最新玩家包](https://github.com/Null-Bot9875/trpg-skill/archive/refs/heads/main.zip)** · [阅读无剧透手册](trpg/references/world.md) · [查看技能指令](trpg/SKILL.md)

## 安装

把本页链接发给自己的 Codex，并发送下面这句话。

```text
请从 https://github.com/Null-Bot9875/trpg-skill 的 main 分支安装 trpg 子目录作为我的用户级 Codex Skill。保留 assets、scripts、references 和 agents 子目录。已有同名版本先比较并备份，避免重复安装。只安装，不要启动程序或连接房间。安装后检查 SKILL.md 是否可读。
```

新开对话后输入 `$trpg 查设定，半身人天生就会开锁吗？`。不用联机也能阅读手册。解压后可直接打开 `trpg/assets/table.html` 练习掷骰，练习结果不会写进战役。

## 加入朋友的房间

1. 确认 Windows 上有 Codex CLI、Node.js 22 或更新版本和 Tailscale。用自己的账号接受房主私发的设备共享邀请。
2. 收到房主给你的专属客人地址后，私下对 Codex 说 `$trpg 加入骰桌`，附上地址。不要把地址、令牌、角色秘密或真实个人资料贴到仓库、Issue 或公开聊天。
3. 可以选模板或自由捏人。送审前检查角色资料，确认公开后才写入角色卡。联机掷骰由服务器结算，回放不重掷。

公开仓库只提供玩家端，不含游戏服务器、邀请码、房主存档、后台仲裁资料或任何账号。联机、审卡和进度恢复需要兼容的房主服务。玩家资料在房主电脑保存，独立审卡会经房主配置的模型处理。Windows 监听可从系统托盘退出，不能自动唤醒已结束的聊天。

## 资料与组件

非官方同好工具。手册是公开资料的简短事实摘记与本团规则，出处见手册，不含授权书籍全文、内页或漫画图像。骰桌使用 [cannon-es](https://github.com/pmndrs/cannon-es)，授权声明随 HTML 保留。
