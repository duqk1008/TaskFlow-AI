# TaskFlow-AI Android APK 打包指南

## 前提条件

打包 APK 需要以下环境（缺一不可）：

| 依赖 | 版本要求 | 说明 |
|------|---------|------|
| **Node.js** | 18+ | 运行 Expo CLI |
| **JDK** | 17+ | Gradle 构建 Android |
| **Android SDK** | API 34+ | Android 编译工具 |
| **JAVA_HOME** | 环境变量 | 指向 JDK 安装目录 |
| **ANDROID_HOME** | 环境变量 | 指向 Android SDK 目录 |

## 方法一：一键脚本（推荐）

### 步骤 1：安装 JDK 17

从以下地址下载安装 JDK 17：

**推荐：Microsoft OpenJDK 17**
```
https://aka.ms/download-jdk/microsoft-jdk-17.0.14-windows-x64.zip
```

下载后解压到 `D:\jdk-17`，然后设置环境变量：
```cmd
set JAVA_HOME=D:\jdk-17
set PATH=%JAVA_HOME%\bin;%PATH%
```

### 步骤 2：运行打包脚本

```cmd
cd taskflow\mobile
build-apk.bat
```

脚本会自动完成：
1. 安装依赖
2. TypeScript 编译检查
3. 生成 Android 原生项目
4. Gradle 构建 APK
5. 复制 APK 到 `release/` 目录

### 步骤 3：获取 APK

打包完成后，APK 文件位于：
```
taskflow/release/TaskFlow-AI-1.8.1.apk
```

## 方法二：EAS 云端构建

如果不想本地安装 JDK/Android SDK，可以使用 Expo EAS 云端构建：

### 步骤 1：登录 Expo 账号
```cmd
cd taskflow\mobile
npx eas login
```
> 首次使用需要在 https://expo.dev 注册账号（免费）

### 步骤 2：开始云端构建
```cmd
npx eas build --platform android --profile preview
```

### 步骤 3：下载 APK
构建完成后，终端会输出下载链接，也可以在 https://expo.dev 后台查看。

## 方法三：开发模式直接运行

如果只想在手机上预览，无需打包：

### 步骤 1：安装 Expo Go
在手机应用商店搜索 **Expo Go** 并安装

### 步骤 2：启动开发服务器
```cmd
cd taskflow\mobile
npx expo start
```

### 步骤 3：手机扫码
用 Expo Go 扫描终端中的二维码即可运行

## 本次更新内容 (v1.0.0 → v1.8.1)

| 更新项 | 说明 |
|--------|------|
| 应用名称 | TaskFlow → **TaskFlow-AI** |
| 新增会议纪要 | 会议列表、创建、编辑、删除 |
| 新增清单分类 | personal_lists 独立表 |
| 数据库升级 | 新增 personal_lists + meeting_minutes 表 |
| 导航优化 | 4 个标签页（任务/个人/会议/设置） |
| UI 优化 | 卡片布局、搜索、下拉刷新 |
