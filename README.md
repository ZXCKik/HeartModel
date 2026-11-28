# 心象 CARDIA · 心脏解剖图谱

一个为手机与微信内置浏览器设计的交互式三维心脏解剖页。模型使用开放授权的真实解剖网格，配合实时 PBR 材质、四腔剖面、瓣膜开合、心动周期与血液流动演示。

![页面预览](preview.png)

## 功能

- **三维交互**：单指旋转、双指捏合缩放，双击空白处复位。
- **结构点选**：心腔、瓣膜、大血管、冠状血管与传导系统均可点选；选中结构会提亮，其余结构压暗。
- **结构信息**：底部信息卡展示名称与一句简介，点击「详情」打开完整解剖说明、关键数据与心动周期作用。
- **静脉与动脉**：按血液氧合状态以红 / 蓝区分，肺循环的例外结构在说明中有标注。
- **心动演示**：60 BPM 下展示心房先收缩、心室后收缩的两阶段搏动；房室瓣与半月瓣按心室时相开合，红蓝粒子示踪血流。
- **四腔剖面**：移除心脏前壁并隐去大血管，显示二尖瓣、三尖瓣、乳头肌、腱索与传导系统；四个编号标注可点击定位腔室。
- **其他操作**：自动旋转、视角复位、结构目录、开放来源与许可说明。
- **适配**：全屏手机布局、安全区域适配、短屏自动缩放、减少动态效果偏好支持。
- **离线自足**：运行时只请求本机静态资源；Three.js 和模型均随站点提供，不依赖 CDN。

## Android APK

已额外打包一个可直接安装的 Android 离线 APK，位于：

```text
android-apk/CARDIA-HeartAtlas-v1.0.0.apk
```

- 应用名：心象心脏
- Android 7.0（API 24）及以上
- 完全离线，模型与页面资源均打包在 APK 内
- 安装说明、签名信息与注意事项见 [`android-apk/README.md`](android-apk/README.md)
- Android 工程源码位于 [`android-apk/source`](android-apk/source)

安装时 Android 会提示“未知来源”，允许当前文件管理器安装即可。APK 使用个人自签名密钥，并非应用商店版本。

## 快速运行

需要 Node.js 18+。

```bash
npm install
npm run dev
```

打开终端显示的地址即可预览。

生产构建：

```bash
npm run build
npm run preview
```

构建产物位于 `dist/`，可直接上传到任何静态托管。

### 在手机上 / 微信里打开

微信不能直接打开本地文件；需要一个可访问的 HTTP(S) 地址。

**同一 Wi-Fi 内测（无需公网部署）**

1. Windows 双击 `start-wechat.bat`，或执行：

   ```bash
   npm install
   npm run build
   npm run preview
   ```

2. 终端会显示 `Network: http://192.168.x.x:4173/` 之类的地址。
3. 手机与电脑连接同一 Wi-Fi，在微信里打开该地址。首次运行时 Windows 防火墙可能询问是否允许 Node.js 访问局域网，请选择允许。

**公开发布（推荐用于分享到微信）**

将 `dist/` 整个目录上传至任意静态托管，例如 Netlify、Vercel、Cloudflare Pages、GitHub Pages、腾讯云 COS / 静态网站托管等，并使用 HTTPS 地址分享。无需后端服务。

注意：必须上传整个 `dist/`（包含 `models/heart.glb` 与 `licenses.txt`），并确保托管服务以正确路径提供 `models/heart.glb`。

## 交互说明

| 操作 | 效果 |
| --- | --- |
| 单指拖动 | 旋转模型 |
| 双指捏合 | 放大 / 缩小 |
| 轻触结构 | 高亮并显示结构卡 |
| 轻触空白处 | 取消选择 |
| 双击空白处 | 复位视角 |
| 播放 | 心动周期、瓣膜运动与血流示踪 |
| 剖面 | 进入 / 退出四腔剖面 |
| 自转 | 开关自动旋转 |
| 复位 | 恢复初始相机角度与缩放 |
| 结构 | 打开完整结构目录；内部结构会自动进入剖面 |

## 技术实现

- **Three.js r170** + 原生 ES modules + Vite 构建。
- 模型：BodyParts3D 来源的真实解剖 GLB（同一文件内包含心腔、四个瓣膜、乳头肌、大血管、冠状动脉、心静脉与传导系统）。
- **材质**：`MeshPhysicalMaterial`，按组织类型分别设置 clearcoat / sheen / envMapIntensity；用 256² 程序化 DataTexture 提供微表面法线与粗糙度；顶点色提供大尺度色差；深层心肌使用独立的暗色内壁材质。
- **剖切**：本地裁剪平面 + 反向裁剪的「去壳」半透明副本 + 内部结构淡入；因原始网格为开放表面，不做封闭截面。
- **瓣膜**：按索引连通分量把每个真实瓣膜几何分割为瓣叶，在瓣环处建立铰链，以四元数驱动周期性开合。
- **心动周期**：60 BPM；心房收缩、等容收缩、心室射血、等容舒张、心室充盈五个阶段。心脏几何、瓣膜、血流与状态条共用同一时相。
- **血流示踪**：4 条路径的 GPU 粒子与拖尾；剖切时自动屏蔽心肌外的大血管路径。
- **适配**：DPR 上限 2，不启用实时阴影或后处理；WebGL 2.0 必需。

## 目录

```text
.
├─ index.html
├─ src/
│  ├─ main.js        # UI、交互、目录、弹层
│  ├─ heart.js       # Three.js 场景、模型、动画、剖面、拾取
│  ├─ materials.js   # PBR 材质与程序化纹理
│  ├─ flow.js        # 血流粒子
│  ├─ content.js     # 解剖文案
│  └─ style.css
├─ public/
│  ├─ models/heart.glb
│  └─ licenses.txt
├─ dist/             # npm run build 生成；可直接部署
├─ android-apk/      # Android 离线 APK、签名文件和 WebView 工程
├─ preview.png
├─ start-wechat.bat
└─ README.md
```

## 来源与授权

本页不是从零雕刻的模型，而是在开放解剖数据上完成的交互改编：

- **BodyParts3D** — © The Database Center for Life Science (DBCLS), Japan，原始解剖数据采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
  - https://dbarchive.biosciencedbc.jp/en/bodyparts3d/
- **Heart Atlas**（w3lld1） — 心腔、瓣膜、大血管与冠状血管网格的整理与再加工；该仓库的 3D 资产采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
  - https://github.com/w3lld1/heart-atlas
- **Three.js** — MIT License。https://threejs.org/

`public/models/heart.glb` 来自 Heart Atlas，原样随站点分发。页面在运行时对其做了材质、纹理、瓣膜运动、剖切与信息交互上的改编；这些改编与模型呈现按 **CC BY-SA 4.0** 共享，并保留上述署名。完整许可文本见 [`public/licenses.txt`](public/licenses.txt)。

如果你将本页公开发布，请保留页面内的来源与许可信息，并遵守 CC BY-SA 4.0 的相同方式共享要求。

## 免责声明

本页面是解剖学习与科普展示，不是医疗器械、诊断工具或生理仿真。解剖描述、尺寸、时间相位与动画均为简化示意，不能替代专业医学建议。若用于教学或公开发布，请结合正式解剖学教材并由具备资质的专业人员审核。
