# 类目数据中心 · 只读展示仓库（ESA 部署）

静态展示页，数据来自仓库内 `data/catalog.json` 快照。部署在阿里云 ESA（静态托管 + 加速），任何人可查看并下载 CSV，无登录、无后端调用。

## 本地预览

```sh
python3 -m http.server 8080
# 打开 http://localhost:8080
```

## 数据更新

由后端 agent 负责（见后端仓库 README）：每月同步完成后运行 `export_snapshot.py` 写入 `data/`，push 到本仓库 `main` 分支后 ESA 自动部署。

- `data/catalog.json` — 数据集目录与大盘数据
- `data/csv/*.csv` — 可下载的明细文件

## 安全提示

本页数据公开可见、可下载。若需限制访问，在 ESA 侧配置访问控制（IP 白名单/鉴权），不要在本仓库放任何密钥或密码。

## 发布

ESA 静态站点源站指向本仓库根目录（或 CI 上传的 OSS 源站）；`index.html` 为入口。`.github/workflows/publish-snapshot.yml` 提供校验与发布占位配置。
