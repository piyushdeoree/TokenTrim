# TokenTrim — AI Cost Intelligence & Prompt Optimization Platform

## 1. Overview

TokenTrim is an AI Cost Intelligence and Prompt Optimization Platform designed to help users reduce unnecessary LLM prompt tokens, estimate API usage costs, compare language model pricing, and understand potential cost savings.

The platform combines a rule-based NLP Engine, a dedicated Cost Engine, a backend API, and a web-based frontend.

TokenTrim analyzes prompts, identifies unnecessary content, generates conservative optimizations, and evaluates the financial impact of using optimized prompts across supported LLM models.

## 2. Key Features

### Prompt Analysis and Optimization
- Analyze prompts for redundancy, verbosity, repeated instructions, and unnecessary context.
- Identify potential prompt inefficiencies.
- Generate optimized prompt candidates using conservative rule-based transformations.
- Validate candidate optimizations before accepting them.
- Preserve important instructions, constraints, identifiers, numbers, and formatting requirements.
- Return the original prompt when a safe optimization cannot be established.

### AI Cost Intelligence
- Estimate LLM input-token costs.
- Estimate output-token costs.
- Calculate total estimated usage costs.
- Compare original and optimized prompt costs.
- Calculate potential cost savings.
- Present cost information using supported currencies.

### Compare Across LLMs
- Compare estimated costs across supported language models.
- Display original and optimized cost estimates.
- Evaluate provider-specific pricing.
- Identify the lowest-cost model among eligible models with officially verified pricing.

### Provider Pricing Integration
The platform includes pricing support for:

- OpenAI
- Anthropic
- Google

Pricing information is maintained through provider-specific adapters and structured pricing data.

### Bring Your Own Key (BYOK)
- Support provider credential integration.
- Allow supported provider executions using user-supplied credentials.
- Track execution-related usage information.
- Support cost estimation when pricing information is available.

Credentials and provider communication are handled through the backend rather than exposing stored secrets in the frontend.

### Currency Selection
Supported display currencies include:

| Currency | Code |
|---|---|
| US Dollar | USD |
| Indian Rupee | INR |
| Euro | EUR |
| British Pound | GBP |
| Japanese Yen | JPY |
| Canadian Dollar | CAD |
| Australian Dollar | AUD |

Currency conversion uses configured reference rates. These rates are not live foreign-exchange market rates.

## 3. System Architecture

TokenTrim consists of four primary application layers.

| Component | Responsibility |
|---|---|
| Frontend | User interface, prompt workflows, cost presentation, and currency selection |
| Backend | API services, authentication, database operations, and application integration |
| NLP Engine | Prompt analysis, optimization, and validation |
| Cost Engine | Pricing, token-based cost calculations, model comparison, and savings analysis |

### Application Workflow

1. The user submits a prompt through the frontend.
2. The backend coordinates the prompt analysis workflow.
3. The NLP Engine analyzes the prompt and generates an optimization candidate.
4. The optimization candidate is validated before acceptance.
5. Token usage information is used by the Cost Engine.
6. The Cost Engine calculates estimated costs using available model pricing.
7. The backend returns the results to the frontend.
8. The frontend displays prompt analysis, optimization results, model comparisons, and potential savings.

## 4. Technology Stack

| Technology | Purpose |
|---|---|
| Python | Backend, NLP Engine, and Cost Engine development |
| FastAPI | Backend API framework |
| Next.js | Frontend framework |
| React | Frontend UI development |
| TypeScript | Frontend type safety |
| PostgreSQL | Application database |
| Alembic | Database migrations |
| JSON | Structured pricing data |
| Pytest | Python testing |
| Jest | Frontend testing |
| ESLint | Frontend code quality |
| Git and GitHub | Version control and collaboration |

## 5. Repository Structure

```text
TokenTrim/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── models/
│   │   ├── schemas/
│   │   └── services/
│   ├── alembic/
│   └── tests/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   └── utils/
│   ├── tests/
│   └── README.md
│
├── nlp_engine/
│   ├── docs/
│   ├── tests/
│   └── requirements.txt
│
├── cost_engine/
│   ├── data/
│   ├── pricing_adapters/
│   ├── tests/
│   ├── analytics.py
│   ├── calculator.py
│   ├── comparison.py
│   ├── currency.py
│   ├── models.py
│   ├── nlp_adapter.py
│   ├── pricing.py
│   ├── pricing_engine.py
│   └── README.md
│
├── docs/
└── README.md
```

## 6. NLP Engine

The NLP Engine is responsible for prompt analysis, optimization, and validation.

It is a conservative, rule-based prompt processing engine rather than a trained language model.

### Main Capabilities

- Token counting.
- Prompt feature extraction.
- Redundancy detection.
- Repeated instruction detection.
- Verbosity and formatting analysis.
- Prompt complexity analysis.
- Conservative prompt optimization.
- Candidate validation and fallback handling.

### Optimization and Validation

The engine identifies potentially unnecessary prompt content and applies conservative transformations.

Validation checks include:
- Numbers and identifiers.
- Negation and polarity.
- Constraints and requirements.
- Code and URLs.
- Output formats.
- Instruction ordering.
- Conditions, exceptions, and scope.

If a candidate fails validation, produces no positive token savings, or encounters an error, the engine falls back to the original prompt.

### Token Counting

- Uses `tiktoken` for supported OpenAI model tokenization when the required encoding is available.
- Uses heuristic token estimates for Claude, Gemini, and unsupported model tokenizers.

### Limitations

- The implementation is English-focused.
- Heuristic token counts are estimates and do not have a verified error bound.
- The validation process cannot prove general semantic equivalence.
- Optimization savings depend on the original prompt; well-written prompts may have little unnecessary content to remove.

## 7. Cost Engine

The Cost Engine is responsible for the financial and pricing calculations used throughout TokenTrim.

### Main Capabilities

- Input-token cost calculation.
- Output-token cost calculation.
- Total estimated cost calculation.
- Original versus optimized cost comparison.
- Provider-specific pricing adapters.
- Pricing data management and history.
- Currency conversion.
- Cost and savings analytics.
- BYOK execution cost support.

### Pricing Adapters

The Cost Engine includes provider-specific adapters for OpenAI, Anthropic, and Google.

Pricing information is maintained in structured JSON files:

```text
cost_engine/data/pricing.json
cost_engine/data/pricing_history.json
```

Pricing verification status is considered during model comparisons. Unverified pricing is excluded from the verified lowest-cost selection.

### Cost Calculation

Input cost:

```text
Input Cost = (Input Tokens / 1,000,000)
             × Input Price per Million Tokens
```

Output cost:

```text
Output Cost = (Output Tokens / 1,000,000)
              × Output Price per Million Tokens
```

Total estimated cost:

```text
Total Cost = Input Cost + Output Cost
```

Potential savings:

```text
Potential Savings = Original Cost - Optimized Cost
```

The Cost Engine uses the pricing information associated with the selected model.

## 8. Frontend

The frontend provides the user-facing interface for TokenTrim.

It is developed using Next.js, React, and TypeScript.

### Main Responsibilities

- Prompt submission and analysis presentation.
- Displaying optimized prompts.
- Showing token usage and potential savings.
- Presenting model cost comparisons.
- Currency selection and monetary formatting.
- BYOK user interface integration.
- Communicating with backend services.

### Currency Display

The frontend supports USD, INR, EUR, GBP, JPY, CAD, and AUD.

Configured reference conversion rates are used for monetary presentation. The rates are not live market exchange rates.

## 9. Backend

The backend connects the frontend, NLP Engine, Cost Engine, database, and supported LLM providers.

It is built using FastAPI and uses PostgreSQL for application data storage.

### Main Responsibilities

- Exposing application APIs.
- Handling authentication.
- Coordinating NLP and Cost Engine operations.
- Managing application data.
- Supporting provider credential workflows.
- Coordinating supported LLM provider executions.
- Returning analysis and cost information to the frontend.

Database migrations are managed through Alembic.

## 10. Installation and Setup

### Prerequisites

- Python and pip.
- Node.js and npm.
- PostgreSQL.
- Git.

### Clone the Repository

```bash
git clone <repository-url>
cd TokenTrim
```

### Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv .venv
```

Activate it in Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Install backend dependencies using the dependency manifest included in the backend directory.

Configure the required backend settings using the project's environment configuration. Never commit secrets or credentials.

### NLP Engine Setup

From the repository root:

```bash
pip install -r nlp_engine/requirements.txt
```

### Frontend Setup

Navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

## 11. Running the Application

### Start the Backend

From the backend directory, with the configured Python environment active:

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

The FastAPI documentation is typically available at:

```text
http://127.0.0.1:8000/docs
```

### Start the Frontend

From the frontend directory:

```bash
npm run dev
```

Open the local address shown in the terminal, typically:

```text
http://localhost:3000
```

Ensure the backend, database, and required application configuration are available before testing integrated workflows.

## 12. Testing and Quality Checks

### NLP Engine

Run the NLP Engine tests from the repository root:

```bash
python -m pytest nlp_engine/tests/
```

Run the evaluation:

```bash
python -m nlp_engine.tests.run_evaluation
```

Run the realistic evaluation:

```bash
python -m nlp_engine.tests.run_realistic_evaluation
```

Run the performance benchmark:

```bash
python -m nlp_engine.tests.run_performance_benchmark
```

### Cost Engine

Run the complete Cost Engine test suite:

```bash
python -m pytest cost_engine/tests/
```

### Backend

Run backend tests from the backend directory:

```bash
pytest
```

### Frontend

Run frontend checks from the frontend directory:

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

Test totals and benchmark results can change as the project evolves. Use the latest test output rather than relying on historical counts.

## 13. Security Considerations

- Do not commit API keys, database passwords, encryption keys, or other secrets.
- Keep sensitive provider credentials under backend control.
- Use environment configuration for private settings.
- Do not expose stored provider credentials to frontend code.
- Validate user input and provider execution results.
- Apply appropriate authentication and authorization to protected operations.

## 14. Limitations and Considerations

- Prompt optimization is rule-based and does not guarantee semantic equivalence.
- Token estimates for unsupported tokenizers may differ from actual provider usage.
- Cost estimates depend on the availability and accuracy of pricing data.
- Provider pricing may change over time.
- Currency conversion uses configured reference rates rather than live exchange rates.
- Estimated costs may differ from final provider invoices.
- Actual BYOK execution costs may be unavailable when pricing information cannot be resolved.
- Optimization savings depend on prompt content and may be modest for already-efficient prompts.

## 15. Team Responsibilities

| Team Member | Responsibility |
|---|---|
| Person 1 | NLP Engine |
| Person 2 | Cost Engine |
| Person 3 | Backend and Database |
| Person 4 | Frontend |
| Additional frontend contribution | BYOK user interface integration |

Each component is developed independently and integrated through the overall TokenTrim application architecture.

## 16. Future Enhancements

Potential areas for further development include:

- Expanded multilingual prompt analysis.
- Improved tokenizer support for additional LLM providers.
- Broader prompt validation and evaluation datasets.
- More extensive provider pricing coverage.
- Improved cost prediction and analytics.
- Expanded performance and reliability testing.
- Additional model comparison capabilities.

---

## Project

**TokenTrim — AI Cost Intelligence & Prompt Optimization Platform**

A modular platform combining prompt optimization, LLM pricing intelligence, cost estimation, and model comparison.
