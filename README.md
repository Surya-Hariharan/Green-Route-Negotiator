<div align="center">

<img src="assets/banner.svg" alt="GreenRoute Negotiator: four agents weigh your trip, the math decides" width="100%">

<br>

[![CI](https://github.com/Surya-Hariharan/Green-Route-Negotiator/actions/workflows/ci.yml/badge.svg)](https://github.com/Surya-Hariharan/Green-Route-Negotiator/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache_2.0-8ee074?style=flat-square)](LICENSE)
![Python](https://img.shields.io/badge/Python-3.11--3.15-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/Expo_58-000020?style=flat-square&logo=expo&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)

### 🌱 A trip planner for Indian cities that shows its working

Compare **car, two-wheeler, cycle, bus, metro and shared car** on door-to-door time, cost and CO₂,
then watch four specialist agents argue it out.

[**✨ Tour**](#-product-tour) &nbsp;•&nbsp; [**🧠 How it decides**](#-how-it-decides) &nbsp;•&nbsp; [**🚀 Run it**](#-run-the-demo-no-api-keys) &nbsp;•&nbsp; [**🔍 Real vs simulated**](#-real-vs-simulated) &nbsp;•&nbsp; [**📚 Docs**](docs/README.md)

<br>

<img src="assets/screenshots/home.jpg" alt="GreenRoute home page: Smarter Routes, Greener Future" width="100%">

</div>

---

## 💡 The pitch

| 😤 The everyday problem | 💚 What GreenRoute does |
|---|---|
| Map apps answer "how fast?" and little else | Puts **time, ₹ and CO₂** side by side, door to door, parking and waiting included |
| "AI recommendations" you can't check | **Rules compute the winner.** A language model may narrate it, never choose it |
| One-size-fits-all advice | **Learns your priorities** each time you overrule it |
| Traffic changes your plan | A **surge re-check** says *switch* or *stay*, and why |
| Empty seats on the same road | **Ride sharing** between signed-in users, contacts shared only after a yes |

---

## ✨ Product tour

> 📸 Every screenshot is the real web app running in **demo mode** with made-up people. The live map is left out of the
> tour because no browser Maps key was configured.

### 1️⃣ Compare every way to get there

<table>
<tr>
<td width="50%" valign="top"><img src="assets/screenshots/planner.jpg" alt="Route comparison with scores for each travel mode and matching rides"></td>
<td width="50%" valign="top">

**One recorded demo trip: Tidel Park → PSG Tech, Coimbatore**

| Mode | Time | Cost | CO₂ | Score ↓ |
|---|--:|--:|--:|--:|
| 🚲 **Cycle** ✅ | 11 min | ₹1.0 | 0 g | **0.53** |
| 🛵 Two-wheeler | 8 min | ₹6.2 | 104 g | 0.59 |
| 👥 Shared car | 15 min | ₹18.9 | 104 g | 1.08 |
| 🚗 Car | 10 min | ₹25.9 | 365 g | 1.29 |

*Lower score wins. Figures are estimates from the seeded rate card and a recorded route.*

- 🧾 Every adjustment the agents made is listed
- 🕒 Plan for now or a later departure
- 💬 Ask *why switch?*, *is traffic real?*, *are emissions exact?*

</td>
</tr>
</table>

### 2️⃣ Watch the agents negotiate

<table>
<tr>
<td width="50%" valign="top">

Two rounds: **opening arguments**, then each agent **concedes or holds its ground**. The Coordinator closes with the
verdict the math already reached.

| Agent | Fights for |
|---|---|
| ⚡ Speed | the quickest door-to-door option |
| ₹ Cost | the cheapest |
| 🌿 Carbon | the cleanest |
| ⛅ Conditions | what is sensible in rain and bad air |
| ⚖️ Coordinator | **your weights**. It alone decides |

🛡️ **Guardrails:** narration can't type its own numbers or crown another winner. If it tries, a template replaces it.

</td>
<td width="50%" valign="top"><img src="assets/screenshots/agents.jpg" alt="Agent debate with final positions, opening arguments and the recommendation"></td>
</tr>
</table>

### 3️⃣ Hit it with a traffic surge

<table>
<tr>
<td width="50%" valign="top"><img src="assets/screenshots/surge.jpg" alt="Surge decision recommending a switch from car to cycling"></td>
<td width="50%" valign="top">

Press **Simulate Traffic Surge**. Cars and buses slow ×1.5, two-wheelers ×1.3. Cycles don't queue.

You are told to **switch** only if the alternative clears **both** gates:

1. 📊 its score is better by at least **0.15**, and
2. 💰 it saves **5 min**, **₹15** or **100 g CO₂**

In the demo, the car stretches from 10 to 13 minutes and the verdict is **SWITCH to cycling**, with a side-by-side
table showing the difference.

*The surge is a simulation, and the app says so on screen.*

</td>
</tr>
</table>

### 4️⃣ Share the ride 🤝

<img src="assets/screenshots/rides.jpg" alt="Rides page: offer a ride and see an accepted seat with the driver's contact" width="100%">

Offer a car or two-wheeler seat, or ask for one that fits your trip. Riders see a first name and approximate places;
**contact details appear only after the driver accepts**.

### 5️⃣ See your impact 📉

<table>
<tr>
<td width="50%"><img src="assets/screenshots/impact.jpg" alt="Impact dashboard with carbon prevented, money saved and journey history"></td>
<td width="50%"><img src="assets/screenshots/profile.jpg" alt="Profile with preferred modes, carbon goal and journey history"></td>
</tr>
<tr>
<td align="center"><b>Impact</b>: CO₂ and money saved against driving alone</td>
<td align="center"><b>Profile</b>: preferences, carbon goal, shareable journeys</td>
</tr>
</table>

<details>
<summary><b>🔐 More screens: sign-in and "How it works"</b> (click to open)</summary>
<br>
<table>
<tr>
<td width="50%"><img src="assets/screenshots/sign-in.jpg" alt="Sign-in page with Google, GitHub and password options"></td>
<td width="50%"><img src="assets/screenshots/how-it-works.jpg" alt="How it works page describing agents, scoring and learning"></td>
</tr>
<tr>
<td align="center">Password, or Google / GitHub once you add keys</td>
<td align="center">The scoring formula, in plain sight</td>
</tr>
</table>
</details>

<details>
<summary><b>📱 On a phone-sized screen</b> (click to open)</summary>
<br>
<p align="center">
<img src="assets/screenshots/phone-home.jpg" alt="Home page at phone width" width="22%">
<img src="assets/screenshots/phone-planner.jpg" alt="Planner at phone width" width="22%">
<img src="assets/screenshots/phone-agents.jpg" alt="Agent debate at phone width" width="22%">
</p>
<p align="center"><i>These are the responsive web app. There is also a native <a href="docs/mobile.md">Expo app</a> with hold-to-talk voice planning.</i></p>
</details>

---

## 🧠 How it decides

```mermaid
flowchart LR
    A([📍 Your trip]) --> B[🛣️ Door-to-door options]
    B --> S[⚡ Speed] & C[₹ Cost] & G[🌿 Carbon] & W[⛅ Conditions]
    S & C & G & W --> K{{⚖️ Coordinator}}
    K --> V([✅ One stored verdict])
    V --> N[💬 Debate, explanation, voice]
    V --> L[🎓 Your choice teaches your weights]
    L -.-> K
    style A fill:#0e7490,color:#fff,stroke:none
    style K fill:#7e22ce,color:#fff,stroke:none
    style V fill:#15803d,color:#fff,stroke:none
```

```text
score = w_time × minutes/10  +  w_cost × ₹/20  +  w_carbon × grams/200  +  air exposure      (lower is better)
```

<details>
<summary><b>🎛️ Try it in your head: what changes with your priority?</b></summary>
<br>

| Preset | Time | Cost | Carbon |
|---|--:|--:|--:|
| ⚖️ Balanced (default) | 0.45 | 0.30 | 0.25 |
| ⚡ Speed | 0.70 | 0.20 | 0.10 |
| ₹ Cost | 0.20 | 0.70 | 0.10 |
| 🌿 Carbon | 0.10 | 0.20 | 0.70 |

Pick something other than the recommendation and your weights shift slightly toward what your pick did better.
Details: [business rules](docs/backend.md#business-rules).
</details>

---

## 🚀 Run the demo (no API keys)

You need **Python 3.11–3.15** and **Node 24+** (or 22.22+).

**1. API**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env            # then set DEMO_MODE=1 in .env
uvicorn app.main:app --reload --port 8000
```

**2. Web** (second terminal)

```bash
cd frontend
npm install
npm run dev
```

**3.** Open **http://localhost:5173**, sign up, and press **View Route** on the demo card. 🎉

<details>
<summary><b>🔑 Unlock the live features with keys</b></summary>
<br>

| Add to `backend/.env` | Unlocks |
|---|---|
| `GOOGLE_MAPS_API_KEY` | 🗺️ Routes for any trip, and Google place search |
| `GROQ_API_KEY` | 💬 AI-worded debate and explanations |
| `ELEVENLABS_API_KEY` | 🔊 Spoken narration and mobile voice planning |
| `WEATHERSTACK_API_KEY` | ⛅ Live weather for the Conditions agent |
| `GOOGLE_OAUTH_*`, `GITHUB_OAUTH_*` | 🔐 [Social sign-in](docs/deployment.md#social-sign-in) |

The live web map needs its own browser key, `VITE_GOOGLE_MAPS_API_KEY`, in `frontend/.env.local`.
</details>

<details>
<summary><b>🐳 Whole stack with Docker and PostgreSQL</b></summary>
<br>

```bash
cp .env.example .env            # set POSTGRES_PASSWORD, JWT_SECRET, GOOGLE_MAPS_API_KEY
docker compose up --build -d    # http://localhost:8080
```

See [deployment](docs/deployment.md).
</details>

<details>
<summary><b>📱 Mobile app</b></summary>
<br>

```bash
cd mobile
npm install
npm run android                 # or: npm run ios  (needs the native toolchain)
```
</details>

---

## 🔍 Real vs simulated

We would rather tell you than have you find out.

| Thing | Status |
|---|---|
| 🛣️ Road routes | ✅ Google Routes (with a key); the demo trip has a recorded one |
| ⚖️ Scoring and verdicts | ✅ Deterministic rules |
| 🤝 Ride offers | ✅ Published by users |
| ₹ Fares and CO₂ factors | ⚠️ Seeded estimates, **not yet verified per city** |
| 🚦 Traffic surge and traffic colouring | 🧪 Simulated |
| 🚌 Bus, 🚇 metro, demo drivers | 🧪 Invented, demo mode only |
| 🚀 Public hosting | ⏳ Containers run locally; not yet deployed to a host |

**Before a public launch:** ride-sharing safety (verification, report, block), verified rate cards, a real transit
source, email verification and password reset, and a privacy policy. Full list: [known gaps](docs/security.md#known-gaps).

---

## 🧰 Under the hood

| Layer | Built with |
|---|---|
| 🌐 Web | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Zod |
| 📱 Mobile | Expo SDK 58, React Native 0.88 |
| ⚙️ API | FastAPI, SQLAlchemy, Alembic |
| 🗄️ Data | PostgreSQL (SQLite for local runs) |
| 📦 Ship | Docker Compose, nginx, GitHub Actions |

```text
backend/    FastAPI service          frontend/   React web app        mobile/   Expo app
docs/       Documentation            assets/     README media         scripts/  Repository checks
```

## 📚 Documentation

| | | |
|---|---|---|
| 🏗️ [Architecture](docs/architecture.md) | ⚙️ [Backend rules](docs/backend.md) | 🔌 [API](docs/api.md) |
| 🌐 [Web](docs/frontend.md) | 📱 [Mobile](docs/mobile.md) | 🗄️ [Database](docs/database.md) |
| 🛠️ [Development](docs/development.md) | 🚢 [Deployment](docs/deployment.md) | 🔒 [Security](docs/security.md) |

## 🤝 Contributing

Ideas and fixes are welcome: read [CONTRIBUTING](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
Run `node scripts/check.mjs` before you open a pull request. Report vulnerabilities via the [security policy](SECURITY.md).

## 📄 License

Copyright 2026 Surya Hariharan. [Apache License 2.0](LICENSE) · [NOTICE](NOTICE)

<div align="center"><br><b>🌱 Smarter routes. Greener future.</b></div>
