@echo off
chcp 65001 >nul
echo ============================================
echo   TaskFlow-AI 移动端 APK 打包脚本
echo ============================================
echo.

cd /d "%~dp0"

:: Step 1: 检查 Node.js
echo [1/6] 检查 Node.js...
node -v >nul 2>&1
if errorlevel 1 (
    echo ❌ 未找到 Node.js，请先安装 Node.js 18+
    pause
    exit /b 1
)
echo ✅ Node.js 已就绪

:: Step 2: 安装依赖
echo [2/6] 安装依赖...
if not exist node_modules (
    call npm install --registry=https://registry.npmmirror.com
) else (
    echo ✅ node_modules 已存在，跳过安装
)

:: Step 3: TypeScript 检查
echo [3/6] TypeScript 编译检查...
call npx tsc --noEmit
if errorlevel 1 (
    echo ❌ TypeScript 编译失败
    pause
    exit /b 1
)
echo ✅ TypeScript 编译通过

:: Step 4: 生成原生 Android 项目
echo [4/6] 生成 Android 原生项目...
call npx expo prebuild --platform android --clean
if errorlevel 1 (
    echo ❌ expo prebuild 失败
    pause
    exit /b 1
)
echo ✅ Android 项目已生成

:: Step 5: Gradle 构建 APK
echo [5/6] Gradle 构建 APK（可能需要 5-10 分钟）...
cd android
call gradlew.bat assembleRelease
if errorlevel 1 (
    echo ❌ Gradle 构建失败
    pause
    exit /b 1
)
cd ..

:: Step 6: 复制 APK
echo [6/6] 复制 APK 文件...
if not exist "..\release" mkdir "..\release"
copy "android\app\build\outputs\apk\release\app-release.apk" "..\release\TaskFlow-AI-1.8.1.apk" >nul
if errorlevel 1 (
    echo ⚠️ 未找到 release APK，尝试 debug 版本...
    copy "android\app\build\outputs\apk\debug\app-debug.apk" "..\release\TaskFlow-AI-1.8.1-debug.apk" >nul
)

echo.
echo ============================================
echo   ✅ APK 打包完成！
echo ============================================
echo.
echo   APK 位置: release\TaskFlow-AI-1.8.1.apk
echo.
echo   安装方式:
echo   1. 将 APK 传输到 Android 手机
echo   2. 打开 APK 文件安装
echo   3. 如提示"未知来源"，请在设置中允许
echo.
pause
