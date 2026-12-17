# FunPocket 游戏厅 1.1.0-rc.1 发布说明

## 新变化

- 根地址改为 FunPocket 游戏厅门户。
- 新增首页、全部游戏、竞技挑战、即将上线导航。
- 游戏库支持筛选和选择，选定游戏后才启用“开始游戏”。
- 《霓光蛇潮》迁移到独立游戏路径，并增加“返回游戏厅”。
- 发布脚本同时打包门户与游戏。

## 发布包

```text
release/funpocket-site-v1.1.0-rc.1.zip
```

SHA-256：

```text
3e92feb3985e1bd9e04456bfb79d6494c9f18f07ce13554499f7fda0920a9a97
```

## CloudBase 更新步骤

1. 打开 CloudBase `uneven-firefly` → 静态网站托管 → 本地项目上传。
2. 选择“压缩包”，上传 `funpocket-site-v1.1.0-rc.1.zip`。
3. 项目名称：`funpocket-site`。
4. 项目框架：`其他`。
5. 安装命令、构建命令留空。
6. 构建产物目录：`./`。
7. 部署路径：`/`。
8. 部署成功后访问根地址，应先看到 FunPocket 游戏厅，再选择《霓光蛇潮》并点击“开始游戏”。

## 回滚

重新上传并部署 `release/funpocket-site-v1.0.2-rc.1.zip`，部署路径保持 `/`。该版本是旧版单游戏入口。
