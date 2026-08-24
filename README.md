# Legal Connect 🏛️

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase)](https://supabase.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

> **AI-Powered Legal Research Platform** — Simplifying Legal Research & Connecting Lawyers, Clients, and Researchers  
> A comprehensive platform that leverages artificial intelligence, machine learning, and retrieval-augmented generation to democratize access to legal services and insights.

## 📋 Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Project Structure](#project-structure)
- [API Endpoints](#api-endpoints)
- [Database Schema](#database-schema)
- [Development Workflow](#development-workflow)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)
<img width="678" height="452" alt="image" src="https://github.com/user-attachments/assets/46bf6aaa-f8d8-4c97-844a-7d013963e5df" />

## Overview

Legal Connect is an end-to-end AI-powered platform designed to revolutionize how legal services are accessed and delivered. It integrates cutting-edge NLP, machine learning, and retrieval-augmented generation (RAG) technologies to provide intelligent legal assistance, case prediction, and lawyer discovery.

### Target Users
- **Clients**: Seeking legal advice and guidance
- **Lawyers**: Offering professional services with AI-powered insights
- **Researchers**: Conducting legal analysis and case studies

## Key Features

### 🔍 **Legal Notice Analyzer**
- Automatically extracts critical information from legal notices using advanced NLP
- Verifies and validates extracted data for accuracy
- Highlights key dates, parties, and case details
- Supports multiple document formats

### 🤖 **AI-Powered Case Insights**
- Predicts case outcomes using trained ML models based on historical judgments
- Analyzes case patterns and judicial decisions
- Provides risk assessment and success probability estimates
- Leverages past judgment data for intelligent recommendations

### 💬 **RAG-Based Chatbot**
- Answers judicial questions with legal context accuracy
- Retrieval-Augmented Generation (RAG) for contextual responses
- Integrates with external AI webhook endpoints for enhanced capabilities
- Supports conversation continuity across sessions

### 👥 **Lawyer Discovery & Ratings**
- Browse verified lawyers with transparent profiles
- View lawyer specializations, experience, and ratings
- Client feedback and transparent rating system
- Direct messaging and consultation requests

### 🌐 **Multilingual Support**
- Accessible in regional languages for inclusivity
- Localized legal terminology
- Makes legal help available to non-English speakers

### 📊 **Dashboard & Analytics**
- Role-based dashboards (Client, Lawyer, Researcher)
- Case tracking and management
- Performance analytics and insights
- File upload and document management

## Tech Stack

### Frontend
- **Framework**: [Next.js 15](https://nextjs.org) (App Router)
- **Language**: [TypeScript 5](https://www.typescriptlang.org)
- **Styling**: [Tailwind CSS 3](https://tailwindcss.com)
- **UI Components**: Custom components with [shadcn/ui](https://ui.shadcn.com) patterns
- **Icons**: Heroicons (SVG)
- **Fonts**: Geist Sans & Geist Mono

### Backend & Database
- **Database**: [Supabase](https://supabase.com) (PostgreSQL)
- **Authentication**: Supabase Auth
- **File Storage**: Supabase Storage
- **Row Level Security**: Database-level RLS policies

### Machine Learning & AI
- **Python**: Flask API for ML models
- **NLP Models**: scikit-learn for text processing
- **ML Models**: Pickle-serialized models for case prediction
- **Vectorization**: TF-IDF vectorizer for document analysis
- **External AI**: Webhook integration for AI assistant

### Development Tools
- **Package Manager**: npm
- **Linting**: ESLint
- **Build Tool**: Next.js built-in
- **Database Migrations**: SQL scripts with version control

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend (Next.js 15)                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Landing    │  │  Dashboard   │  │     Auth     │      │
│  │     Page     │  │   (3 roles)  │  │   Routes     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              API Routes (Next.js Route Handlers)            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   /predict   │  │   /chat      │  │   /hello     │      │
│  │  (ML Model)  │  │  (Webhook)   │  │  (Utils)     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└────────────────────────┬─────────────────────────────────────┘
                         │
        ┌────────────────┼────────────────┐
        ▼                ▼                ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│  Supabase    │  │  Flask API   │  │   External   │
│  Database    │  │  (ML Models) │  │     AI       │
│  + Storage   │  │  (Python)    │  │  Webhook     │
└──────────────┘  └──────────────┘  └──────────────┘
```

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** 18.0 or higher
- **npm** 8.0 or higher (or yarn, pnpm, bun)
- **Git** for version control
- **Python** 3.8+ (for Flask ML backend)
- A **Supabase** account and project

### System Requirements
- Minimum 2GB RAM
- 500MB disk space
- Modern web browser (Chrome, Firefox, Safari, Edge)

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/MOHAMEDHAMDEEN-LEARNER/Legal_Connect.git
cd legal_connect
```

### 2. Install Frontend Dependencies

```bash
npm install
# or
yarn install
# or
pnpm install
```

### 3. Install Backend Dependencies (Python)

```bash
cd model
pip install -r requirements.txt
cd ..
```

### 4. Set Up Environment Variables

Copy the example environment file and update it with your credentials:

```bash
cp .env.example .env
cp .env.example .env.local
```

Edit `.env.local` with your Supabase credentials:

```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# External AI Webhook (Optional)
NEXT_PUBLIC_AI_WEBHOOK_URL=your_webhook_url
```

### 5. Initialize Database

Run the database schema setup:

```bash
# In Supabase SQL Editor, execute:
# Copy contents of database/schema.sql
```

Or use the provided migration scripts:

```bash
npm run db:migrate
```

## Configuration

### Supabase Setup

1. Create a new Supabase project at [supabase.com](https://supabase.com)
2. Navigate to **SQL Editor** and run `database/schema.sql`
3. Configure **Row Level Security (RLS)** policies for each table
4. Set up storage buckets for document uploads
5. Copy your API URL and keys to `.env.local`

### Authentication

Legal Connect uses Supabase Auth with the following flow:

- Users sign up with email/password
- Email verification (optional)
- Role assignment (client, lawyer, researcher)
- JWT token-based session management
- Middleware-based route protection

### Database Types

Generate TypeScript types from Supabase:

```bash
npx supabase gen types typescript --project-id <project-id> > src/types/database.types.ts
```

## Usage

### Start All Services

```bash
./start-all.sh
```

This script starts both the Next.js frontend and Flask backend simultaneously.

### Frontend Only

```bash
npm run dev
```

Access the application at [http://localhost:3000](http://localhost:3000)

### Backend (Flask) Only

```bash
node start-flask.mjs
# or
npm run start-flask
```

Flask API runs on `http://localhost:5000`

### Production Build

```bash
npm run build
npm run start
```

### Linting

```bash
npm run lint
```

## Project Structure

```
legal_connect/
├── src/
│   ├── app/
│   │   ├── (auth)/                    # Authentication routes
│   │   │   ├── login/page.tsx
│   │   │   └── signup/page.tsx
│   │   ├── (dashboard)/               # Protected dashboard routes
│   │   │   ├── client/                # Client dashboard
│   │   │   │   ├── page.tsx
│   │   │   │   ├── consultations/
│   │   │   │   ├── insights/
│   │   │   │   ├── lawyers/
│   │   │   │   ├── profile/
│   │   │   │   ├── questions/
│   │   │   │   └── upload/
│   │   │   ├── lawyer/                # Lawyer dashboard
│   │   │   │   ├── ai-assistant/
│   │   │   │   ├── analyzer/
│   │   │   │   ├── cases/
│   │   │   │   ├── feedback/
│   │   │   │   ├── insights/
│   │   │   │   ├── profile/
│   │   │   │   └── requests/
│   │   │   └── researcher/            # Researcher dashboard
│   │   ├── api/
│   │   │   ├── chat/webhook/route.ts  # RAG chatbot webhook
│   │   │   ├── predict/route.ts       # ML prediction endpoint
│   │   │   └── hello/route.ts         # Health check
│   │   ├── globals.css                # Global styles
│   │   ├── layout.tsx                 # Root layout
│   │   └── page.tsx                   # Landing page
│   ├── components/
│   │   ├── dashboard/                 # Dashboard components
│   │   │   ├── DashboardHeader.tsx
│   │   │   ├── Sidebar.tsx
│   │   │   └── LawyerSidebar.tsx
│   │   ├── layout/                    # Layout components
│   │   │   ├── Header.tsx
│   │   │   └── Footer.tsx
│   │   └── ui/                        # Reusable UI components
│   │       └── Button.tsx
│   ├── config/
│   │   └── site.ts                    # Site configuration
│   ├── hooks/
│   │   └── useLocalStorage.ts         # Custom hooks
│   ├── lib/
│   │   ├── supabase.ts                # Supabase client
│   │   └── utils.ts                   # Utility functions
│   ├── middleware.ts                  # Next.js middleware for auth
│   └── types/
│       ├── database.ts                # Auto-generated DB types
│       └── index.ts                   # TypeScript interfaces
│
├── model/
│   ├── flask_api_prod.py              # Flask ML API server
│   ├── requirements.txt               # Python dependencies
│   ├── model.pkl                      # Trained ML model
│   ├── vectorizer.pkl                 # TF-IDF vectorizer
│   └── metadata.json                  # Model metadata
│
├── database/
│   ├── schema.sql                     # Database schema
│   ├── migrations/
│   │   ├── add_lawyer_features.sql
│   │   ├── add_legal_questions.sql
│   │   ├── check_lawyer_profile.sql
│   │   ├── fix_lawyer_profiles.sql
│   │   ├── fix_profile_rls_policy.sql
│   │   └── set_user_as_lawyer.sql
│   └── README.md                      # DB documentation
│
├── prediction/
│   ├── insights-page.tsx              # Insights UI
│   └── predict-route.ts               # Prediction logic
│
├── public/
│   ├── image.png
│   ├── landing.png
│   └── image copy.png
│
├── .github/
│   └── copilot-instructions.md        # AI coding instructions
│
├── eslint.config.mjs
├── next.config.ts
├── tsconfig.json
├── package.json
├── package-lock.json
├── postcss.config.mjs
└── README.md
```

## API Endpoints

### Authentication
- `POST /auth/signup` - Register new user
- `POST /auth/login` - User login
- `POST /auth/logout` - User logout
- `GET /auth/user` - Get current user

### Predictions (ML)
- `POST /api/predict` - Get case prediction
  - Request body: `{ caseData: {...} }`
  - Response: `{ prediction: number, confidence: number, similar_cases: [] }`

### Chat & RAG
- `POST /api/chat/webhook` - Send message to RAG chatbot
  - Request body: `{ message: string, sessionId?: string }`
  - Response: `{ response: string, sessionId: string }`

### Utilities
- `GET /api/hello` - Health check endpoint

## Database Schema

### Core Tables

**users**
- `id` (UUID, PK)
- `email` (VARCHAR)
- `role` (ENUM: client, lawyer, researcher)
- `created_at` (TIMESTAMP)

**profiles**
- `user_id` (UUID, FK)
- `full_name` (VARCHAR)
- `avatar_url` (VARCHAR)
- `bio` (TEXT)
- `specialization` (VARCHAR)
- `rating` (NUMERIC)

**cases**
- `id` (UUID, PK)
- `user_id` (UUID, FK)
- `title` (VARCHAR)
- `description` (TEXT)
- `status` (ENUM)
- `created_at` (TIMESTAMP)

**consultations**
- `id` (UUID, PK)
- `client_id` (UUID, FK)
- `lawyer_id` (UUID, FK)
- `status` (ENUM)
- `created_at` (TIMESTAMP)

See `database/schema.sql` for complete schema with all tables and relationships.

## Development Workflow

### 1. Create a Feature Branch

```bash
git checkout -b feature/your-feature-name
```

### 2. Make Your Changes

- Write code following the project conventions
- Use TypeScript for type safety
- Follow ESLint rules

### 3. Test Locally

```bash
npm run dev
npm run lint
```

### 4. Commit Changes

```bash
git add .
git commit -m "feat: description of your feature"
```

### 5. Push and Create PR

```bash
git push origin feature/your-feature-name
```

Create a Pull Request on GitHub for review.

## Deployment

### Deploy to Vercel (Recommended)

1. Push your code to GitHub
2. Connect repository to [Vercel](https://vercel.com)
3. Set environment variables in Vercel dashboard
4. Vercel auto-deploys on push to main

```bash
# Or deploy via CLI
npm install -g vercel
vercel --prod
```

### Deploy to Other Platforms

**Docker**:
```bash
docker build -t legal-connect .
docker run -p 3000:3000 legal-connect
```

**AWS/DigitalOcean**: Use standard Node.js deployment practices.

## Troubleshooting

### Database Connection Issues
```bash
# Verify Supabase credentials in .env.local
# Check database is accessible
# Ensure RLS policies allow your operations
```

### Authentication Not Working
```bash
# Clear browser cookies
# Verify NEXT_PUBLIC_SUPABASE_URL is correct
# Check Supabase Auth settings
```

### ML Model Not Predicting
```bash
# Verify Flask API is running
# Check model.pkl and vectorizer.pkl exist
# Review Flask server logs
```

### Type Errors
```bash
# Regenerate database types
npx supabase gen types typescript --project-id <project-id> > src/types/database.types.ts
```

## Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit changes (`git commit -m 'feat: Add AmazingFeature'`)
4. Push to branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

### Code Standards
- Follow TypeScript best practices
- Write meaningful commit messages
- Update README if adding features
- Add comments for complex logic
- Test before submitting PR

## License

This project is licensed under the **MIT License** - see [LICENSE](LICENSE) file for details.

## Support & Contact

- 📧 Email: [support@legalconnect.io](mailto:support@legalconnect.io)
- 🐛 Issues: [GitHub Issues](https://github.com/MOHAMEDHAMDEEN-LEARNER/Legal_Connect/issues)
- 💬 Discussions: [GitHub Discussions](https://github.com/MOHAMEDHAMDEEN-LEARNER/Legal_Connect/discussions)

## Acknowledgments

Built with ❤️ using:
- [Next.js](https://nextjs.org) - React framework
- [Supabase](https://supabase.com) - Backend & database
- [Tailwind CSS](https://tailwindcss.com) - Styling
- [TypeScript](https://www.typescriptlang.org) - Type safety
- [scikit-learn](https://scikit-learn.org) - Machine learning

---

**Legal Connect** © 2024. Making legal services accessible through AI.

