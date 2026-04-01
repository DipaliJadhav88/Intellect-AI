# Intellect AI Workspace: Technical Documentation

## 1. Overview
Intellect AI is a sophisticated, project-centric AI workspace designed for seamless collaboration, research, and creative generation. It integrates advanced multimodal AI capabilities with a robust cloud backend to provide a unified environment for managing ideas and conversations.

---

## 2. Core Technology Stack

### Frontend Architecture
- **Framework**: [React 18+](https://react.dev/) with [Vite](https://vitejs.dev/) for high-performance development and optimized production builds.
- **Language**: [TypeScript](https://www.typescriptlang.org/) for type safety and improved developer experience.
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) for utility-first, responsive design.
- **Animations**: [Framer Motion](https://www.framer.com/motion/) (via `motion/react`) for smooth UI transitions and interactive elements.
- **Icons**: [Lucide React](https://lucide.dev/) for a consistent and modern icon set.

### Backend & Infrastructure (Firebase)
- **Authentication**: [Firebase Authentication](https://firebase.google.com/docs/auth) using Google Sign-in for secure user access.
- **Database**: [Cloud Firestore](https://firebase.google.com/docs/firestore) (NoSQL) for real-time data synchronization of projects, chats, messages, and sources.
- **Security**: Granular [Firestore Security Rules](https://firebase.google.com/docs/firestore/security/get-started) ensuring data isolation and user privacy.

### Artificial Intelligence (Google Gemini API)
- **Text Generation**: `gemini-3-flash-preview` for fast, intelligent reasoning and chat responses.
- **Image Generation**: `gemini-2.5-flash-image` for high-quality visual creation from text prompts.
- **Text-to-Speech (TTS)**: `gemini-2.5-flash-preview-tts` for generating audible AI voices.
- **Speech-to-Text (STT)**: `gemini-3-flash-preview` for accurate transcription of voice recordings.

---

## 3. Step-by-Step Implementation Detail

### Step 1: Environment & Project Setup
The project was initialized using a Vite React-TypeScript template. Tailwind CSS was configured as the primary styling engine, and essential dependencies like `lucide-react`, `motion`, and `@google/genai` were installed.

### Step 2: Firebase Integration & Data Modeling
- **Configuration**: A `firebase.ts` utility was created to initialize the Firebase app using environment variables.
- **Schema Design**: A `firebase-blueprint.json` was defined to map the data structure:
    - `/projects`: Top-level user projects.
    - `/projects/{id}/sources`: Subcollection for project-specific context (URLs, files).
    - `/chats`: User chat sessions, optionally linked to projects.
    - `/chats/{id}/messages`: Individual message history.

### Step 3: Authentication Flow
Implemented a robust authentication system that listens to `onAuthStateChanged`. Users must sign in via Google to access their private workspace. All data is automatically scoped to the authenticated `uid`.

### Step 4: Project-Centric Workspace
- **Sidebar Management**: Developed a dynamic sidebar for creating, renaming, and deleting projects.
- **Contextual Scoping**: When a project is selected, the workspace filters chats and provides specific "Sources" (context) to the AI, allowing for "Project-Aware" conversations.

### Step 5: Advanced AI Chat Logic
- **Multimodal Prompting**: The `generateTextResponse` function handles text, file attachments (Base64), and project context.
- **Image Auto-Detection**: Implemented a keyword-based detection system. If a user asks to "create" or "draw" something, the app automatically switches to the Image Generation model.
- **Conversation Memory**: The system maintains a sliding window of message history to provide coherent, context-aware responses.

### Step 6: Voice & Accessibility Features
- **Voice Recording (STT)**: Uses the browser's `MediaRecorder` API to capture audio, which is then sent to Gemini for transcription and immediate processing.
- **Audible AI (TTS)**: Integrated a voice toggle. When enabled, AI responses are sent to the TTS model, and the resulting audio is played back to the user using the Web Audio API.

### Step 7: Security & Validation
- **Firestore Rules**: Implemented "Default Deny" rules. Users can only read/write data they own.
- **Input Sanitization**: All user inputs are validated before being sent to Firestore or AI models.

---

## 4. Key Features Summary
| Feature | Technology Used |
| :--- | :--- |
| **Real-time Chat** | Firestore `onSnapshot` + Gemini 3 Flash |
| **Image Creation** | Gemini 2.5 Flash Image |
| **Voice Input** | MediaRecorder API + Gemini Transcription |
| **Audible Voice** | Gemini 2.5 Flash TTS + HTML5 Audio |
| **Project Sources** | Firestore Subcollections + Context Injection |
| **Responsive UI** | Tailwind CSS + Framer Motion |

---

## 5. Future Roadmap
- **Source Indexing**: Deep parsing of PDF and DOCX files for even more accurate context.
- **Collaborative Projects**: Sharing projects between multiple users with real-time presence.
- **Custom AI Personas**: Allowing users to define specific "experts" for different projects.
