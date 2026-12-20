# TokenIQ – LLM Cost Optimizer

**TokenIQ** is an AI-powered Large Language Model (LLM) Cost Optimization Platform that helps users analyze AI workloads, discover suitable AI models, compare model pricing, and identify opportunities to reduce LLM API costs while maintaining the required quality.

TokenIQ provides workload-based cost analysis, intelligent model recommendations, optimization strategies, interactive cost breakdowns, and downloadable reports through a user-friendly web interface.

## 🚀 Key Features

1. Workload Configuration
- Configure one or multiple AI workloads.
- Select AI providers and models.
- Specify monthly API requests.
- Define average input and output tokens.
- Choose task type and quality requirements.
- Configure repeated prompt prefix and batch processing percentages.

2. AI Workload Assistant
- Describe AI workloads using natural language.
- Extract workload details from user conversations.
- Automatically identify workload parameters.
- Review and confirm workload details before analysis.
- Save and manage chatbot conversations.

3. Intelligent Model Recommendations
- Recommend suitable models based on workload requirements.
- Compare models across multiple AI providers.
- Consider task type, quality requirements, and pricing.
- Discover available models through provider APIs when configured.
- Use the built-in model catalog when live discovery is unavailable.

4. LLM Cost Analysis
- Calculate estimated monthly LLM costs.
- Compare current and optimized costs.
- Analyze individual workloads and multiple workloads.
- Display potential monthly and annual savings.
- Identify the most cost-effective eligible models.

5. Cost Optimization Techniques

TokenIQ uses four optimization strategies:

- **Model Downgrade:** Recommends a lower-cost model that meets the required quality level.
- **Prompt Caching:** Reduces input token costs for repeated prompt prefixes when supported by the model.
- **Batch Processing:** Applies available batch pricing discounts to eligible requests.
- **Smart Routing:** Routes eligible requests to lower-cost models to reduce overall expenses.

6. Reports and Analytics
- View detailed workload analysis.
- Display cost comparison and savings breakdowns.
- Visualize optimization results using charts.
- Generate PDF cost analysis reports.
- Share reports through email when email delivery is configured.

7. User Authentication
- User registration and login.
- Separate manual and chatbot authentication.
- Password reset functionality.
- Session-based access to protected features.

🛠️ Technology Stack

Frontend
- React.js
- TypeScript
- Vite
- HTML5
- CSS3
- Zod
- Vitest

Backend
- Node.js
- JavaScript (ES Modules)
- Native Node.js HTTP Server
- SQLite
- REST APIs

AI and Model Integration
- OpenAI
- Anthropic
- Google Gemini
- Mistral
- DeepSeek
- Groq

Development and Testing
- Git
- GitHub
- ESLint
- Node.js Test Runner
- Vitest

## 📂 Project Structure

```text
LLM-Cost-Optimizer/
│
├── backend/
│   ├── data/
│   ├── src/
│   │   ├── aiExtractor.mjs
│   │   ├── auth.mjs
│   │   ├── catalog.mjs
│   │   ├── chatbotService.mjs
│   │   ├── costEngineServer.mjs
│   │   ├── db.mjs
│   │   ├── emailService.mjs
│   │   ├── modelDiscovery.mjs
│   │   └── server.mjs
│   │
│   ├── tests/
│   ├── package.json
│   └── .env.example
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── data/
│   │   ├── schemas/
│   │   ├── styles/
│   │   ├── tests/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   └── main.tsx
│   │
│   ├── package.json
│   └── vite.config.ts
│
├── .gitignore
└── README.md
```

⚙️ Installation and Setup

Prerequisites
- Node.js (v22.5 or newer, for the built-in `node:sqlite` module).
- npm
- Git

1. Clone the Repository

```bash
git clone https://github.com/manepranjal27/TokenIQ.git
```

2. Navigate to the Project Folder

```bash
cd TokenIQ
```

3. Backend Setup

Open a terminal:

```bash
cd backend
npm install
```

Create a `.env` file inside the backend folder using `.env.example` as a reference.

Start the backend:

```bash
npm run dev
```

The backend runs on:

```text
http://localhost:8787
```

4. Frontend Setup

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL displayed in the terminal by Vite to access the application.

Note:Keep both backend and frontend terminals running while using TokenIQ.

🔄 Application Workflow

1. Register or log in to TokenIQ.
2. Configure workloads manually or describe them using the AI Assistant.
3. Review and confirm workload information.
4. Analyze the configured workload.
5. View suitable model recommendations.
6. Compare current and optimized costs.
7. Explore the four optimization techniques.
8. Review cost savings and visual analytics.
9. Generate or share the analysis report.

🔐 Environment Configuration

The backend uses environment variables for optional AI provider integrations and email delivery.

Refer to `backend/.env.example` for the available configuration options.

Supported AI provider API key variables:

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GEMINI_API_KEY`
- `MISTRAL_API_KEY`
- `DEEPSEEK_API_KEY`
- `GROQ_API_KEY`

Live AI extraction, live model discovery, and email delivery depend on the relevant provider credentials and configuration.



🎯 Project Objective

The objective of TokenIQ is to help developers and organizations make informed decisions about LLM usage by analyzing workload requirements, identifying suitable models, estimating costs, and applying practical optimization techniques.

TokenIQ aims to make AI application development more cost-efficient without overlooking quality requirements.

🔮 Future Enhancements

- Additional LLM provider integrations.
- Real-time API usage monitoring.
- Advanced model performance benchmarking.
- More detailed cost analytics.
- Automated workload optimization.

