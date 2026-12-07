<div align="center">

<!-- BANNER -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f2027,50:2c5364,100:00c6ff&height=260&section=header&text=EyeCode&fontSize=70&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=An%20IDE%20for%20Writing%20and%20Learning%20Java&descAlignY=58&descSize=18" width="100%" alt="EyeCode" />

<!-- TYPING SVG -->
<a href="#%EF%B8%8F-overview">
  <img src="https://readme-typing-svg.demolab.com/?font=Fira+Code&size=20&duration=3000&pause=1000&color=00C6FF&center=true&vCenter=true&width=650&lines=Write+and+run+Java;Explore+integrated+documentation;Practice+with+challenges+and+lessons" alt="Write and run Java, explore documentation, and practice with challenges and lessons" />
</a>

<br><br>

<!-- BADGES -->
<img src="https://img.shields.io/badge/Java-25%2B-00C6FF?style=for-the-badge&logo=openjdk&labelColor=0f2027" alt="Java 21+" />
<img src="https://img.shields.io/badge/Architecture-Modular-2c5364?style=for-the-badge&labelColor=0f2027" alt="Modular architecture" />
<img src="https://img.shields.io/badge/IDE-Desktop%20%2B%20Web-00c6ff?style=for-the-badge&labelColor=0f2027" alt="Desktop and Web IDE" />
<img src="https://img.shields.io/badge/Status-In%20Development-2c5364?style=for-the-badge&labelColor=0f2027" alt="In development" />

<br><br>

<!-- NAVEGAÇÃO -->
<p align="center">
  <a href="#%EF%B8%8F-overview"><kbd>&nbsp; <b>Overview</b> &nbsp;</kbd></a>
  <a href="#-features"><kbd>&nbsp; <b>Features</b> &nbsp;</kbd></a>
  <a href="#-getting-started"><kbd>&nbsp; <b>Getting Started</b> &nbsp;</kbd></a>
  <a href="#web-version"><kbd>&nbsp; <b>Web Version</b> &nbsp;</kbd></a>
  <a href="#-system-architecture"><kbd>&nbsp; <b>Architecture</b> &nbsp;</kbd></a>
  <a href="#-architecture-decision-records-adr"><kbd>&nbsp; <b>ADRs</b> &nbsp;</kbd></a>
  <a href="#-roadmap"><kbd>&nbsp; <b>Roadmap</b> &nbsp;</kbd></a>
</p>

</div>

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:00c6ff,100:0f2027&height=3&section=header" width="100%"/>

<br>

## 👁️ Overview

**EyeCode** is an IDE for writing and learning Java. You can open a Maven project, look up a Java concept while editing, or practice it in a guided lesson or a challenge with tests.

The project uses a local Java backend and a React/TypeScript workspace with Monaco. Electron hosts the desktop app. The Web Shell can also run in a browser. [Architecture](docs/ARCHITECTURE.md#runtime-web-principal)

<p align="center">
  <img src="assets/readme/welcome-desktop.png" alt="EyeCode Welcome screen in the desktop app" width="100%" />
</p>

<br>

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:00c6ff,100:0f2027&height=3&section=header" width="100%"/>

<br>

## 🧩 Features

<table align="center">
<tr>
<td align="center" width="20%"><h3>💻</h3><a href="#code-editor"><b>Code Editor</b></a></td>
<td align="center" width="20%"><h3>📚</h3><a href="#integrated-documentation"><b>Documentation</b></a></td>
<td align="center" width="20%"><h3>🎯</h3><a href="#challenges"><b>Challenges</b></a></td>
<td align="center" width="20%"><h3>🎓</h3><a href="#lessons"><b>Lessons</b></a></td>
<td align="center" width="20%"><h3>🌐</h3><a href="#web-version"><b>Web Version</b></a></td>
</tr>
</table>

### Code Editor

Edit Java in Monaco with contextual completion, diagnostics and split editor groups. Run code from the workspace and inspect output in the console or work from the integrated terminal.

[Editor and document ownership](docs/ARCHITECTURE.md#document-authority-and-editor-ownership) · [Working with Monaco](docs/DEVELOPMENT_GUIDE.md#como-trabalhar-com-monaco)

<div align="center">
  <img src="assets/readme/code-editor.gif" alt="EyeCode editor with split groups, Java completion and run output" width="100%" />
</div>

### Integrated Documentation

Open **Documentação** to read Java concepts, API references and guides in editor tabs alongside your code. Challenges can link directly to the articles that explain the concepts they use.

[Documentation in the Web Shell](docs/ARCHITECTURE.md#6-web-shell-e-ownership-de-protocolo) · [Article collection](src/main/resources/documentation/content)

<div align="center">
  <img src="assets/readme/integrated-documentation.gif" alt="Integrated Java documentation open alongside source code" width="100%" />
</div>

### Challenges

Browse **Desafios** by track, take a challenge into its own workspace and edit the starter code. Each task includes examples and a test suite. Run the tests to see which cases pass and inspect the details of any failures.

[Challenge catalog](src/main/resources/challenges/catalog.json) · [Challenge statements and examples](src/main/resources/challenges/statements.json)

<div align="center">
  <img src="assets/readme/challenges.gif" alt="A Java challenge with the task, source code and test results" width="100%" />
</div>

### Lessons

Follow **Aulas** from a runnable example to guided practice. The visual guide explains the code in short steps and can replay typing where a demonstration is animated. During practice, the checklist tracks the steps as you edit the code or check the latest run's output.

[Learning design and lesson models](docs/AUDITORIA_AULAS.md) · [Authoring lessons](docs/DEVELOPMENT_GUIDE.md#como-adicionar-uma-lesson)

<div align="center">
  <img src="assets/readme/lessons.gif" alt="A Java lesson with the visual guide and guided practice checklist" width="100%" />
</div>

### Web Version

The Web Shell runs in a regular browser while keeping the Java backend local. Start it with `mvn exec:java` from the repository root, then open the loopback URL printed by the launcher.

<div align="center">
  <img src="assets/readme/web-welcome-chrome.png" alt="EyeCode Welcome screen running in Google Chrome at a local address" width="100%" />
</div>

[Browser workflow and runtime details](docs/DEVELOPMENT_GUIDE.md#getting-started) · [Web-first architecture](docs/ARCHITECTURE.md#runtime-web-principal)

<br>

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:00c6ff,100:0f2027&height=3&section=header" width="100%"/>

<br>

## 🚀 Getting Started

For desktop development, set up Maven, Node.js and JDK 25 as described in the [desktop setup guide](docs/DEVELOPMENT_GUIDE.md#electron-desktop-development-mode).

```powershell
cd src/main/web
npm ci
npm run electron:dev
```

The script builds the frontend, packages the Java Web Shell and opens Electron. The Java build targets Java 21 and the desktop launcher uses Temurin 25 by default.

For the browser workflow, build the frontend and compile the backend, then run `mvn exec:java` from the repository root and open the loopback URL printed by the launcher. See [Web Version](#web-version) and the [Development Guide](docs/DEVELOPMENT_GUIDE.md#getting-started).

<br>

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:00c6ff,100:0f2027&height=3&section=header" width="100%"/>

<br>

## 🏗 System Architecture

The Java core owns documents and language features. The Web Shell exposes those capabilities to React and Monaco. The architecture guide explains the shared runtime, workspace and protocol that connect them. [Architecture](docs/ARCHITECTURE.md)

```text
src/main/
 ├── java/com/eyecode/              Java core, runtime and Web Shell controllers
 ├── web/                           React, TypeScript, Monaco and Electron
 └── resources/
      ├── documentation/content/   Integrated articles
      ├── challenges/              Challenge catalog and statements
      └── learning/lessons/         Lesson catalog and content
```

### Project Documentation

| Guide | What it covers |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | System components, dependency boundaries, protocol and runtime flows |
| [Development Guide](docs/DEVELOPMENT_GUIDE.md) | Setup, testing and extension points |
| [Lessons Audit](docs/AUDITORIA_AULAS.md) | Teaching approach, lesson models and activity design |

<br>

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:00c6ff,100:0f2027&height=3&section=header" width="100%"/>

<br>

## 📘 Architecture Decision Records (ADR)

<details open>
<summary><b>ADR 0001 — Web-first runtime</b></summary>

How the local Web Shell became the primary interface. [Read ADR 0001](docs/adr/0001-web-first-runtime.md)

</details>

<details>
<summary><b>ADR 0002 — Composition and dependency direction</b></summary>

How the application assembles services and keeps the core independent of UI toolkits. [Read ADR 0002](docs/adr/0002-dependency-direction.md)

</details>

<details>
<summary><b>ADR 0005 — Editor document ownership</b></summary>

Where document state and editing commands live. [Read ADR 0005](docs/adr/0005-editor-document-ownership-boundary.md)

</details>

[All architecture decisions](docs/adr)

<br>

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:00c6ff,100:0f2027&height=3&section=header" width="100%"/>

<br>

## 🗺 Roadmap

- [x] Java editor and integrated documentation
- [x] Challenge catalog with test feedback
- [x] Java fundamentals with demonstrations and guided practice
- [ ] Expand the lesson catalog with more guided activities

<br>

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:00c6ff,100:0f2027&height=3&section=header" width="100%"/>

<br>

## 📄 License

EyeCode's original project code is licensed under the **GNU General Public License, version 3 or (at your option) any later version** (SPDX identifier: `GPL-3.0-or-later`). The full license text is in the repository's [`LICENSE`](LICENSE) file.

Third-party components bundled with or used by EyeCode (Electron, Chromium, the bundled Temurin JDK, Java and frontend dependencies, Monaco, and others) **retain their own respective licenses** and are not covered by EyeCode's license. Their attribution and license texts ship with the desktop distribution under `resources/third-party-notices/` and are documented in [`third-party-notices/THIRD-PARTY-NOTICES.md`](third-party-notices/THIRD-PARTY-NOTICES.md).

GPL-3.0-or-later does not prohibit commercial use or paid redistribution; it requires that derivative works be shared under the same license terms. Policies about freely accessible extension catalogs (if introduced later) are separate from this project license and require their own review.

<br>

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:00c6ff,100:0f2027&height=3&section=header" width="100%"/>

<div align="center">

⭐ Follow EyeCode's development if you want to see how the editor and learning workspace evolve.

</div>

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f2027,50:2c5364,100:00c6ff&height=150&section=footer" width="100%"/>



