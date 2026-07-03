<#
.SYNOPSIS
    TaskFlow v1.1.0 — 构建与打包脚本 (PowerShell 增强版)

.DESCRIPTION
    自动完成 TypeScript 编译、Vite 构建、electron-builder 打包全部流程。
    产出: NSIS 安装程序 + 便携版 (Windows x64)

.PARAMETER SkipTest
    跳过单元测试（加快构建速度）

.PARAMETER Clean
    构建前清理所有旧产物（包括 release/）

.PARAMETER PortableOnly
    仅构建便携版，跳过 NSIS 安装程序

.EXAMPLE
    .\build-package.ps1
    完整构建 + 测试 + 打包

.EXAMPLE
    .\build-package.ps1 -SkipTest
    跳过测试，快速打包

.EXAMPLE
    .\build-package.ps1 -Clean
    完整清理后重新构建

.EXAMPLE
    .\build-package.ps1 -PortableOnly
    仅构建便携版（免安装）
#>

param(
    [switch] $SkipTest,
    [switch] $Clean,
    [switch] $PortableOnly
)

$ErrorActionPreference = "Stop"
$OutputEncoding = [Console]::OutputEncoding = [Text.Encoding]::UTF8

# ────────────────────────────────────────
# 工具函数
# ────────────────────────────────────────

function Write-Step {
    param([int]$Step, [string]$Title)
    Write-Host "`n[$Step/7] $Title" -ForegroundColor Cyan
    Write-Host ("─" * 60) -ForegroundColor DarkGray
}

function Write-OK {
    param([string]$Msg)
    Write-Host "  ✓ $Msg" -ForegroundColor Green
}

function Write-Warn {
    param([string]$Msg)
    Write-Host "  ⚠ $Msg" -ForegroundColor Yellow
}

function Write-Error {
    param([string]$Msg)
    Write-Host "  ✗ $Msg" -ForegroundColor Red
}

function Format-FileSize {
    param([string]$Path)
    if (Test-Path $Path) {
        $size = [math]::Round((Get-Item $Path).Length / 1MB, 1)
        return "$size MB"
    }
    return "N/A"
}

# ────────────────────────────────────────
# 主流程
# ────────────────────────────────────────

Clear-Host
Write-Host ""
Write-Host "╔══════════════════════════════════════════════════════╗" -ForegroundColor Blue
Write-Host "║     TaskFlow v1.1.0 — 构建与打包脚本 (PowerShell)   ║" -ForegroundColor Blue
Write-Host "║     Windows 桌面端项目任务管理器                     ║" -ForegroundColor Blue
Write-Host "╚══════════════════════════════════════════════════════╝" -ForegroundColor Blue
Write-Host ""

# ──────── 1. 环境检测 ────────
Write-Step -Step 1 -Title "检测构建环境"

try {
    $nodeVersion = node -v
    Write-OK "Node.js: $nodeVersion"
} catch {
    Write-Error "未找到 Node.js，请先安装 Node.js 22+"
    Write-Host "        下载地址: https://nodejs.org/"
    exit 1
}

$pkgMgr = "pnpm"
try {
    $pnpmVersion = pnpm -v
    Write-OK "pnpm:    $pnpmVersion"
} catch {
    Write-Warn "未找到 pnpm，回退到 npm"
    $pkgMgr = "npm"
}

Write-OK "CWD:     $(Get-Location)"

# ──────── 2. 清理 ────────
Write-Step -Step 2 -Title "清理构建产物"

if (Test-Path "dist") {
    Remove-Item -Recurse -Force "dist" -ErrorAction SilentlyContinue
    Write-OK "已删除 dist/"
}

if ($Clean) {
    if (Test-Path "release") {
        Write-Warn "正在删除 release/ ..."
        Remove-Item -Recurse -Force "release" -ErrorAction Stop
        Write-OK "已删除 release/"
    }
} else {
    if (Test-Path "release") {
        Write-Warn "release/ 存在，如打包失败请加 -Clean 参数清理"
    }
}

# ──────── 3. 依赖检查 ────────
Write-Step -Step 3 -Title "依赖检查"

if (-not (Test-Path "node_modules")) {
    Write-Host "  首次构建，正在安装依赖..."
    & $pkgMgr install
    if ($LASTEXITCODE -ne 0) { throw "依赖安装失败" }
} else {
    Write-OK "node_modules 已存在"
}

# ──────── 4. 单元测试（可选） ────────
if (-not $SkipTest) {
    Write-Step -Step "T" -Title "单元测试 (vitest run)"
    & $pkgMgr run test:run
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "单元测试未全部通过，但继续构建..."
    } else {
        Write-OK "单元测试全部通过"
    }
} else {
    Write-Host "`n  ⏭ 跳过单元测试 (-SkipTest)" -ForegroundColor DarkGray
}

# ──────── 5. 主进程构建 ────────
Write-Step -Step 4 -Title "构建主进程 (TypeScript)"

& $pkgMgr run build:main
if ($LASTEXITCODE -ne 0) { throw "主进程构建失败" }
Write-OK "主进程构建完成"

# ──────── 6. 渲染进程构建 ────────
Write-Step -Step 5 -Title "构建渲染进程 (Vite)"

& $pkgMgr run build:renderer
if ($LASTEXITCODE -ne 0) { throw "渲染进程构建失败" }
Write-OK "渲染进程构建完成"

# ──────── 7. 打包 ────────
Write-Step -Step 6 -Title "打包安装程序 (electron-builder)"
Write-Host "  目标: Windows x64 NSIS 安装程序 + 便携版" -ForegroundColor DarkGray

# 便携版
Write-Host "`n  --- 便携版 (win-unpacked) ---" -ForegroundColor Yellow
& $pkgMgr run package:dir
if ($LASTEXITCODE -ne 0) { throw "便携版打包失败" }

if (-not $PortableOnly) {
    # NSIS 安装程序
    Write-Host "`n  --- NSIS 安装程序 ---" -ForegroundColor Yellow
    & $pkgMgr run package
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "NSIS 安装程序打包失败！可尝试:"
        Write-Host "    1. 关闭所有 TaskFlow.exe 进程"
        Write-Host "    2. 删除 release/ 目录"
        Write-Host "    3. 重新运行 .\build-package.ps1 -Clean"
    }
}

# ──────── 验证 ────────
Write-Step -Step 7 -Title "验证打包产物"

$setupExe = "release\TaskFlow-1.1.0-Setup.exe"
$portableExe = "release\win-unpacked\TaskFlow.exe"

if (Test-Path $setupExe) {
    Write-OK "NSIS 安装程序: $setupExe ($(Format-FileSize $setupExe))"
} elseif (-not $PortableOnly) {
    Write-Error "NSIS 安装程序未找到: $setupExe"
}

if (Test-Path $portableExe) {
    Write-OK "便携版:        $portableExe ($(Format-FileSize $portableExe))"
} else {
    Write-Error "便携版未找到: $portableExe"
}

# ──────── 完成 ────────
Write-Host ""
Write-Host "╔══════════════════════════════════════════════════════╗" -ForegroundColor Green
Write-Host "║  🎉 打包完成！                                      ║" -ForegroundColor Green
Write-Host "║                                                    ║" -ForegroundColor Green
Write-Host "║  安装程序: release\TaskFlow-1.1.0-Setup.exe           ║" -ForegroundColor Green
Write-Host "║  便携版:   release\win-unpacked\TaskFlow.exe          ║" -ForegroundColor Green
Write-Host "╚══════════════════════════════════════════════════════╝" -ForegroundColor Green
Write-Host ""
