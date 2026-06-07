# ★ USIF Adaptive VR Military Training System — Web Platform

> **⚠ 本版本说明**：这是研究生论文答辩过程中**吸取专家评审意见后的补充修订版本**，作为开发过程文件存档。不覆盖原始版本。

## 项目概述 / Project Overview

**USIF (Unified Stress Inoculation Framework)** 是一个基于虚拟现实的军事射击训练 Web 平台，用于博士研究论文的系统原型展示。该系统通过实时生物特征监测（心率/HRV）实现渐进式压力脱敏训练，帮助军事学员减轻训练焦虑。

**USIF** is a VR-based military shooting training web platform developed as a doctoral research prototype. The system implements progressive stress desensitization through real-time biometric monitoring (HR/HRV), helping military trainees reduce training anxiety.

| 信息 / Info | 内容 / Details |
|-------------|---------------|
| **研究课题** | Virtual Reality Military Training to Desensitize and Reduce Stress Among Trainees |
| **研究者** | Guan Jian (关 健) |
| **所属院校** | Faculty of Decorative Arts, Silpakorn University, Thailand (泰国艺术大学) |
| **版本** | v1.0.0-process (过程文件版本 — 吸取答辩意见修订) |
| **日期** | 2026-06-07 |

---

## 本次修订内容 / Revision Notes

本版本基于论文答辩时专家评审委员会的反馈意见进行了以下关键改进：

### ✅ 新增功能

1. **研究知情同意流程 (Informed Consent Flow)**
   - 三步引导式流程：项目介绍 → 知情同意书 → 参与者登记
   - 知情同意书包含：研究目的、程序、风险与收益、保密性、自愿参与、联系方式
   - 参与者必须勾选同意后才能继续

2. **中英文双语支持 (Bilingual EN/CN)**
   - 一键切换中文/英文界面
   - 所有引导步骤、知情同意书、隐私声明均支持双语
   - 语言偏好保存在 sessionStorage

3. **参与者隐私保护声明**
   - 明确告知参与者姓名仅研究者可见
   - 其他参与者、教官、系统用户无法看到身份信息
   - 所有发表结果仅使用匿名学员编号

---

## 系统架构 / System Architecture

```
19_USIF_WebApp/
├── client/                    # 前端 (Vite dev server)
│   ├── index.html             # 入口 — 引导流程 + 角色选择
│   ├── trainee.html           # 学员训练客户端 (Three.js 3D)
│   ├── instructor.html        # 教官实时监控仪表盘
│   ├── admin.html             # 管理员面板
│   ├── css/
│   │   └── trainee.css        # 学员页面样式
│   └── js/trainee/
│       ├── main.js            # 学员主逻辑
│       ├── SceneManager.js    # Three.js 场景管理器
│       ├── ShootingRange.js   # 室内射击场环境
│       ├── TargetSystem.js    # 靶标系统
│       ├── GunController.js   # 武器控制器
│       ├── ParticleSystem.js  # 粒子特效
│       ├── AudioManager.js    # 音频管理器
│       └── BehaviorTracker.js # 行为数据采集
├── server/                    # 后端 (Express + Socket.IO)
│   ├── index.js               # 服务器入口
│   ├── config/                # 数据库配置
│   ├── models/                # Sequelize 数据模型
│   │   ├── User.js
│   │   ├── TrainingSession.js
│   │   ├── BehaviorLog.js
│   │   ├── SurveyResponse.js
│   │   └── AdminUser.js
│   ├── routes/                # REST API 路由
│   │   ├── users.js
│   │   ├── sessions.js
│   │   ├── behavior.js
│   │   ├── survey.js
│   │   └── admin.js
│   ├── middleware/             # JWT 认证中间件
│   └── utils/                 # 工具函数
├── public/                    # 静态资源
│   ├── favicon.svg
│   └── icons.svg
├── docs/                      # 文档与截图
│   └── screenshots/
├── vite.config.js             # Vite 配置 (代理后端 API)
├── package.json
└── .env                       # 环境变量
```

---

## 技术栈 / Tech Stack

| 层级 | 技术 |
|------|------|
| **前端框架** | Vite 8 + Vanilla JS |
| **3D 渲染** | Three.js 0.184 (WebGL) |
| **后处理** | EffectComposer (Bloom, SSAO) |
| **实时通信** | Socket.IO 4.8 |
| **后端** | Express 4.21 |
| **数据库** | MySQL (Sequelize 6 ORM) |
| **认证** | JWT (jsonwebtoken) |
| **音频** | Howler.js 2.2 |
| **图表** | Chart.js 4.5 |
| **字体** | Google Fonts (Inter, Orbitron) |

---

## 页面截图 / Screenshots

### 1. 研究引导 — 项目介绍 / Onboarding — Project Introduction

| English | 中文 |
|---------|------|
| ![Onboarding EN](docs/screenshots/01_onboarding_intro_en.png) | ![Onboarding 中文](docs/screenshots/02_onboarding_intro_zh.png) |

### 2. 知情同意书 / Informed Consent

| English | 中文 |
|---------|------|
| ![Consent EN](docs/screenshots/04_onboarding_consent_en.png) | ![Consent 中文](docs/screenshots/03_onboarding_consent_zh.png) |

### 3. 参与者登记 / Participant Registration

| English | 中文 |
|---------|------|
| ![Name EN](docs/screenshots/05_onboarding_name_en.png) | ![Name 中文](docs/screenshots/06_onboarding_name_zh.png) |

### 4. 主界面 — 角色选择 / Main Landing — Role Selection

![Main Landing](docs/screenshots/07_main_landing.png)

### 5. 学员训练客户端 / Trainee Client (Three.js 3D)

![Trainee Page](docs/screenshots/08_trainee_page.png)

### 6. 教官监控仪表盘 / Instructor Dashboard

![Instructor Dashboard](docs/screenshots/09_instructor_page.png)

### 7. 管理员面板 / Admin Panel

![Admin Panel](docs/screenshots/10_admin_page.png)

---

## 核心功能 / Core Features

### 🎯 VR 射击训练系统 (Trainee Client)
- **Three.js 3D 射击场** — 20m×30m 室内靶场，5 条射击通道
- **第一人称视角** — Pointer Lock 鼠标瞄准 + WASD 移动
- **三级渐进难度**：
  - L1: 熟悉阶段 (静态靶标，无环境音)
  - L2: 受控暴露 (移动靶标，枪声环境)
  - L3: 全压力 (不规则靶标，爆炸 + 烟雾)
- **4-7-8 呼吸引导** — 压力超阈值自动触发

### 📊 教官实时监控 (Instructor Dashboard)
- **实时心率/HRV 监测** — 通过 Socket.IO 推送
- **30 名学员同时监控** — 网格视图 + 详细面板
- **一键干预** — 暂停训练 / 触发呼吸 / 降低难度 / 发送消息
- **训练会话控制** — 全局启动 / 暂停 / 紧急停止

### 🔐 管理员面板 (Admin Panel)
- **数据导出** — 训练数据 CSV 导出
- **用户管理** — 学员账号管理
- **系统统计** — 整体训练效果分析

### 🧠 USIF 自适应引擎 (Adaptive Engine)
- **500ms 决策循环** — SENSE → ANALYZE → DECIDE → ACT
- **阈值逻辑**：
  - 舒适区 (HR<90, RMSSD>35) → 升级难度
  - 最优区 (90≤HR≤110) → 保持当前
  - 过载区 (HR>120 或 RMSSD<15) → 呼吸干预

---

## 快速开始 / Quick Start

### 环境要求
- Node.js ≥ 18
- MySQL 8.0+ (后端数据库，可选)

### 1. 安装依赖
```bash
cd 19_USIF_WebApp
npm install
```

### 2. 启动前端开发服务器
```bash
npm run dev
```
访问 http://localhost:5173

### 3. 启动后端 (可选，需要 MySQL)
```bash
# 先配置 .env 中的数据库连接
npm run server
```

---

## API 接口 / API Endpoints

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/health` | 健康检查 |
| `POST` | `/api/users/register` | 用户注册 |
| `POST` | `/api/users/login` | 用户登录 |
| `POST` | `/api/sessions` | 创建训练会话 |
| `PUT` | `/api/sessions/:id` | 更新会话数据 |
| `POST` | `/api/behavior/batch` | 批量提交行为数据 |
| `POST` | `/api/survey` | 提交问卷 |
| `GET` | `/api/admin/stats` | 管理统计数据 |
| `GET` | `/api/admin/export` | 导出 CSV 数据 |

### WebSocket 事件

| 事件 | 方向 | 说明 |
|------|------|------|
| `trainee:join` | Client→Server | 学员加入 |
| `trainee:heartbeat` | Client→Server | 心率数据推送 |
| `trainee:shot` | Client→Server | 射击事件 |
| `instructor:join` | Client→Server | 教官加入 |
| `instructor:command` | Client→Server | 教官指令 |
| `trainees:list` | Server→Client | 在线学员列表 |

---

## 版本说明 / Version History

| 版本 | 日期 | 说明 |
|------|------|------|
| **v1.0.0-process** | 2026-06-07 | 吸取答辩意见修订版 — 新增知情同意流程、中英双语、隐私声明 |

> 📝 本版本为论文答辩过程中的补充修订文件，用于记录根据专家评审意见所做的改进。不替代原始提交版本。

---

## 许可 / License

本项目为学术研究用途，仅限论文相关使用。

This project is for academic research purposes only.

---

**Guan Jian (关 健) | Silpakorn University | 2026**
