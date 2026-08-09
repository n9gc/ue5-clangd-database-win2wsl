# 把 ue5 生成的 clangd 数据库从 Windows 迁移到 WSL 格式

> [!IMPORTANT]
> 在使用本仓库之前，先试试 `ln -s /mnt/c/<clangd在windows的路径> /usr/bin/clangd` 并且添加 `--compile-commands-dir=.` 选项，看看能不能解决你的问题

## 为什么有这个仓库

我在 Windows 上开发游戏，所以我安装的是 Windows 版本的虚幻 5 引擎， UBT 给 clangd 生成的 `compile_commands.json` 也自然都是 Windows 的路径。

然而我的 vim 安装在 WSL 里，所以我想用 vim 来进行 cpp 开发，就需要改文件的路径 `C:\` 为 `/mnt/c/` 。

UBT 生成的 `compile_commands.json` 中全是 `.rsp` 文件（据说在至少早于 5.7 版本的某个版本中有选项能关闭，但我用的是 5.7 以上），没法通过在一个文件中进行简单路径替换来完成，我只能写一个小程序来批量替换了。

> 本项目使用[「精确类型」多包项目模板](https://github.com/accurtype/monodemo)创建

## 如何使用

0. 确保你的 wsl 有安装 `node` 和 `pnpm`
1. 克隆本仓库
2. 在仓库根目录下执行 `pnpm i`
3. 执行 `./packages/main/bin/run.ts makedb --help` ，看说明
4. 用

