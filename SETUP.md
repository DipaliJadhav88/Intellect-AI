# Intellect AI Workspace: Local Setup Guide

Follow these steps to set up the Intellect AI Workspace on your local machine.

---

## 1. Prerequisites
- **Node.js**: Version 18 or higher.
- **npm**: Version 9 or higher.
- **Firebase Project**: A project set up in the [Firebase Console](https://console.firebase.google.com/).
- **Google Gemini API Key**: Obtainable from [Google AI Studio](https://aistudio.google.com/).

---

## 2. Step-by-Step Setup

### Step 1: Clone the Repository
Download or clone the project source code to your local machine.

### Step 2: Install Dependencies
Open your terminal in the project root and run:
```bash
npm install
```

### Step 3: Configure Environment Variables
Create a `.env` file in the root directory and add your Gemini API key:
```env
VITE_GEMINI_API_KEY="your_gemini_api_key_here"
GEMINI_API_KEY="your_gemini_api_key_here"
```

### Step 4: Configure Firebase
1.  Go to your Firebase Project settings.
2.  Add a **Web App** to your project.
3.  Copy the `firebaseConfig` object.
4.  Update the `firebase-applet-config.json` file in the root directory with your project's details:
    ```json
    {
      "apiKey": "YOUR_API_KEY",
      "authDomain": "YOUR_AUTH_DOMAIN",
      "projectId": "YOUR_PROJECT_ID",
      "appId": "YOUR_APP_ID",
      "firestoreDatabaseId": "(default)"
    }
    ```

### Step 5: Deploy Firestore Rules (Optional but Recommended)
Ensure your Firestore database has the correct security rules. You can copy the content of `firestore.rules` from this project and paste it into the **Rules** tab of your Firestore console.

### Step 6: Run the Development Server
Start the app locally:
```bash
npm run dev
```
The app will be available at `http://localhost:3000`.

---

## 3. Why Use Firebase?

Intellect AI leverages Firebase for several critical backend functions:

-   **Authentication**: We use **Firebase Auth** with Google Sign-in to provide a secure, zero-config login experience. It handles user sessions and identity without requiring a custom backend.
-   **Real-time Database**: **Cloud Firestore** is used to store projects, chats, and messages. Its real-time listeners (`onSnapshot`) allow the UI to update instantly across devices whenever data changes.
-   **Security**: **Firestore Security Rules** ensure that users can only access their own data, providing robust privacy and data isolation at the database level.
-   **Scalability**: Firebase's serverless architecture allows the app to scale automatically as more users join, without managing servers.

---

## 4. API Purposes & Technology

The core intelligence of the workspace is powered by the **Google Gemini API**:

| API / Model | Purpose |
| :--- | :--- |
| **gemini-3-flash-preview** | The primary "brain" for text generation, reasoning, and summarizing project context. |
| **gemini-2.5-flash-image** | Used specifically for generating high-quality images from text descriptions. |
| **gemini-2.5-flash-preview-tts** | Converts AI text responses into audible speech for the "Voice" feature. |
| **Speech-to-Text (STT)** | Gemini 3 Flash is also used to transcribe your voice recordings into text prompts. |

---

## 5. Troubleshooting
- **Firebase Auth Errors**: Ensure you have added `localhost` to the **Authorized Domains** list in the Firebase Auth settings.
- **API Key Errors**: Double-check that your Gemini API key is active and correctly set in the `.env` file.
- **Firestore Permissions**: If you can't see your chats, ensure your Firestore rules are deployed and you are signed in.
