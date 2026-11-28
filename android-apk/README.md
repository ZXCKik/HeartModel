# 心象心脏 · Android APK

**文件：** `CARDIA-HeartAtlas-v1.0.0.apk`

这是已完成的网页版「心象 CARDIA · 心脏解剖图谱」的 Android 离线封装。所有三维网格、材质、脚本和界面资源都打包在 APK 内，运行时不需要服务器或网络。

- 应用名称：心象心脏
- 包名：`com.cardia.heartatlas`
- 版本：1.0.0（versionCode 1）
- 最低 Android：7.0（API 24）
- 目标 Android：14（API 34）
- 屏幕：支持竖屏与横屏，自动适配手机尺寸
- APK 大小：约 2.0 MB
- 已在 Android 14（API 34）x86_64 模拟器中安装、启动并验证主要交互；断网重启后仍可正常加载，确认完全离线运行。模拟器使用软件渲染，首次加载较慢；真机使用 GPU 会快得多。
- SHA-256：

```text
6f4ab1154eb2742f542c4e016685eab01c83b8d79d9c1d7a962c550c1fae5d82
```

## 安装

1. 用数据线、微信文件传输助手、网盘或蓝牙把 `CARDIA-HeartAtlas-v1.0.0.apk` 传到 Android 手机。
2. 在手机文件管理器中点开 APK。
3. 首次安装时，系统会提示“禁止安装未知应用”：
   - 点击“设置”，允许当前文件管理器 / 浏览器安装应用；
   - 返回后继续安装。
4. 如果 Google Play 保护提示“未知开发者”，选择“仍然安装”。这是未上架应用商店的自签名 APK，不是恶意软件。
5. 安装完成后，从桌面打开「心象心脏」。

也可以在开启 USB 调试后安装：

```bash
adb install -r CARDIA-HeartAtlas-v1.0.0.apk
```

## 系统要求与排错

- 需要 Android System WebView（或 Chrome）支持 **WebGL 2.0**。绝大多数 2017 年后的设备均支持。
- 如果打开后只有深色背景或提示图形错误：
  - 在应用商店更新 **Android System WebView** 和 **Chrome**；
  - 确认系统设置中未禁用硬件加速 / 开发者选项中的“强制进行 GPU 渲染”等相关开关；
  - 尝试重启手机后再次打开。
- 如提示“应用未安装”，先卸载旧版本（如果安装过由其他密钥签名的同名应用），再重新安装。
- 页面中的外部来源链接会调用系统浏览器打开；主体内容完全离线。

## 已包含的交互

- 单指旋转、双指缩放、双击空白复位
- 点选心腔、瓣膜、大血管、冠状血管、传导系统并高亮
- 底部结构卡：名称、一句简介、内联「详情」弹层
- 四腔剖面（隐去大血管）、可点击腔室标注
- 60 BPM 心动周期、四个瓣膜开合、血流粒子示踪
- 自动旋转、结构目录、视角复位、关于 / 许可页

## 隐私

应用不包含广告、统计 SDK 或追踪代码。三维资源完全从 APK 本地读取，不会上传任何数据。清单中保留了 `INTERNET` 权限，仅作为打开来源链接或 WebView 异常时的兜底；页面自身没有发起外部网络请求。外部链接默认交给系统浏览器。

## 签名与升级

- APK 已使用 APK Signature Scheme v2 / v3 签名，可直接在 Android 7.0+ 安装。
- 签名材料位于 `signing/`：
  - `cardia-release.keystore`
  - `signing-info.txt`（包含别名和密码）
- **请妥善保管整个 `signing/` 文件夹。** 它用于给未来版本签名；丢失后将无法对已安装的应用进行原地升级。
- 这是个人自签名密钥，不是 Google Play 的官方签名；如需上架 Google Play，应使用 Play App Signing 并妥善处理密钥迁移。

## 内容来源与许可

本 APK 包含同一个开放授权解剖模型及改编内容：

- **BodyParts3D** — © The Database Center for Life Science (DBCLS), Japan，原始解剖数据采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- **Heart Atlas**（w3lld1） — 心腔、瓣膜、血管网格的整理与再加工，3D 资产采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
- **Three.js** — MIT License。

APK 内的网页「关于」页和 `source/app/assets/www/licenses.txt` 保留了完整署名与许可说明。公开发布或再分发时请保留这些内容，并遵守 CC BY-SA 4.0 的相同方式共享要求。

> 本应用用于解剖学学习与科普展示，不是医疗器械、诊断工具或生理仿真。若用于教学或正式传播，请由专业解剖/医学人员审核。

## 文件夹说明

```text
android-apk/
├─ CARDIA-HeartAtlas-v1.0.0.apk   ← 直接安装的成品
├─ README.md                      ← 本文件
├─ SHA256.txt
├─ icon-512.png
├─ signing/                       ← 更新签名密钥，请勿公开
└─ source/                        ← 可重建的 Android WebView 工程
   ├─ BUILD.md
   └─ app/...
```

`source/app/assets/www/` 是已经构建好的网页资源。网页源项目在上一级目录；更新网页后，重新运行网页项目的 `npm run build`，把新的 `dist/` 覆盖到 `source/app/assets/www/`，再按 `source/BUILD.md` 编译并签名即可。
