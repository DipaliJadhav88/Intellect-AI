/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Plus, 
  Search, 
  Image as ImageIcon, 
  Mic, 
  Paperclip, 
  Send, 
  MoreHorizontal, 
  Folder, 
  MessageSquare, 
  LogOut, 
  LogIn, 
  ChevronRight, 
  ChevronDown, 
  Trash2, 
  Edit2, 
  Check, 
  X,
  Loader2,
  Menu,
  Terminal,
  Brain,
  Code,
  Globe,
  BookOpen,
  Layout,
  HelpCircle,
  Volume2,
  VolumeX,
  Sparkles,
  Upload,
  Link,
  Github,
  Database,
  Slack
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { format } from 'date-fns';
import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";
import { 
  auth, 
  db, 
  signIn, 
  logOut, 
  handleFirestoreError, 
  OperationType 
} from './firebase';
import { 
  onAuthStateChanged, 
  User 
} from 'firebase/auth';
// @ts-ignore
import { read, utils } from 'xlsx';
// @ts-ignore
import * as pdfjs from 'pdfjs-dist';
// @ts-ignore
import mammoth from 'mammoth';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  PieChart, 
  Pie, 
  Cell, 
  AreaChart, 
  Area 
} from 'recharts';

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  serverTimestamp, 
  getDocs,
  getDocFromServer,
  Timestamp
} from 'firebase/firestore';
import { cn } from './lib/utils';
import { Message, Chat, Project, Source } from './types';

const apiKey = process.env.GEMINI_API_KEY || import.meta.env.VITE_GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: apiKey || '' });

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

function ChartRenderer({ chartData }: { chartData: Message['chartData'] }) {
  if (!chartData) return null;

  const { type, data, title, xAxisKey, yAxisKey } = chartData;

  const renderChart = () => {
    switch (type) {
      case 'bar':
        return (
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={xAxisKey} />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey={yAxisKey} fill="#8884d8" />
          </BarChart>
        );
      case 'line':
        return (
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={xAxisKey} />
            <YAxis />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey={yAxisKey} stroke="#8884d8" />
          </LineChart>
        );
      case 'pie':
        return (
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              outerRadius={80}
              fill="#8884d8"
              dataKey={yAxisKey}
              nameKey={xAxisKey}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        );
      case 'area':
        return (
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={xAxisKey} />
            <YAxis />
            <Tooltip />
            <Legend />
            <Area type="monotone" dataKey={yAxisKey} stroke="#8884d8" fill="#8884d8" />
          </AreaChart>
        );
      default:
        return null;
    }
  };

  return (
    <div className="w-full h-[300px] mt-4 p-4 bg-white border border-zinc-200 rounded-xl shadow-sm">
      <h3 className="text-sm font-semibold mb-4 text-zinc-900">{title}</h3>
      <ResponsiveContainer width="100%" height="100%">
        {renderChart() || <div>Unsupported chart type</div>}
      </ResponsiveContainer>
    </div>
  );
}

interface AddSourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  onAddSource: (name: string, type: Source['type'], url?: string, file?: File) => Promise<void>;
}

function AddSourcesModal({ isOpen, onClose, projectName, onAddSource }: AddSourcesModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const sources = [
    { icon: Upload, label: 'Upload files', desc: 'PDF, DOCX, TXT, and more', type: 'file' as const, color: 'bg-blue-50 text-blue-600' },
    { icon: Globe, label: 'Add from URL', desc: 'Import content from any website', type: 'url' as const, color: 'bg-emerald-50 text-emerald-600' },
    { icon: Slack, label: 'Connect Slack', desc: 'Sync conversations and files', type: 'slack' as const, color: 'bg-purple-50 text-purple-600' },
    { icon: Github, label: 'Link GitHub', desc: 'Import code and documentation', type: 'github' as const, color: 'bg-zinc-100 text-zinc-900' },
    { icon: Database, label: 'Google Drive', desc: 'Sync your cloud documents', type: 'drive' as const, color: 'bg-yellow-50 text-yellow-600' },
    { icon: Link, label: 'Other links', desc: 'Notion, Obsidian, and more', type: 'link' as const, color: 'bg-orange-50 text-orange-600' },
  ];

  const handleSourceClick = async (source: typeof sources[0]) => {
    let name = source.label;
    let url = '';

    if (source.type === 'url') {
      const inputUrl = prompt('Enter the URL:');
      if (!inputUrl) return;
      try {
        url = inputUrl;
        name = new URL(inputUrl).hostname;
      } catch (e) {
        name = inputUrl;
      }
    } else if (source.type === 'file') {
      fileInputRef.current?.click();
      return;
    }

    await onAddSource(name, source.type, url);
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        await onAddSource(file.name, 'file', undefined, file);
      }
      onClose();
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          multiple 
          onChange={handleFileChange}
        />
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-zinc-900/40 backdrop-blur-sm"
        />
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-2xl bg-white rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div className="p-8 border-b border-zinc-100 flex items-center justify-between">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold text-zinc-900">Add sources</h2>
              <p className="text-sm text-zinc-500">Give Intellect AI more context for <span className="font-semibold text-zinc-900">{projectName}</span></p>
            </div>
            <button 
              onClick={onClose}
              className="p-2 hover:bg-zinc-100 rounded-full text-zinc-400 transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {sources.map((source, i) => (
                <button 
                  key={i}
                  onClick={() => handleSourceClick(source)}
                  className="flex items-start gap-4 p-4 rounded-2xl border border-zinc-100 hover:border-zinc-300 hover:bg-zinc-50 transition-all text-left group"
                >
                  <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center shrink-0", source.color)}>
                    <source.icon className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-zinc-900 group-hover:text-black transition-colors">{source.label}</div>
                    <div className="text-xs text-zinc-500 leading-relaxed">{source.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="p-8 bg-zinc-50 border-t border-zinc-100 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <HelpCircle className="w-4 h-4" />
              Need help connecting a source?
            </div>
            <button 
              onClick={onClose}
              className="px-6 py-2 bg-zinc-900 text-white rounded-full text-sm font-medium hover:bg-zinc-800 transition-colors"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [projectTab, setProjectTab] = useState<'chats' | 'sources'>('chats');
  const [isAddSourcesModalOpen, setIsAddSourcesModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const extractTextFromFile = async (file: File): Promise<string> => {
    const fileType = file.type;
    
    if (fileType === 'application/pdf') {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
        let text = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          text += content.items.map((item: any) => item.str).join(' ') + '\n';
        }
        return text;
      } catch (err) {
        console.error('PDF extraction error:', err);
        return 'Failed to extract text from PDF.';
      }
    } else if (
      fileType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
      fileType === 'application/vnd.ms-excel' ||
      file.name.endsWith('.xlsx') || 
      file.name.endsWith('.xls') ||
      file.name.endsWith('.csv')
    ) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const workbook = read(arrayBuffer, { type: 'array' });
        let text = '';
        workbook.SheetNames.forEach(sheetName => {
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = utils.sheet_to_json(worksheet) as any[];
          const totalRecords = jsonData.length;
          
          text += `Sheet: ${sheetName}\n`;
          text += `Total Records: ${totalRecords}\n`;
          
          if (totalRecords > 0) {
            const columns = Object.keys(jsonData[0]);
            text += `Columns: ${columns.join(', ')}\n\n`;
            
            text += `--- DATA SUMMARY (Programmatically Calculated) ---\n`;
            columns.forEach(col => {
              const values = jsonData.map(row => row[col]).filter(v => v !== undefined && v !== null);
              const uniqueValues = new Set(values);
              
              if (typeof values[0] === 'number') {
                const sum = values.reduce((a, b) => a + b, 0);
                const avg = sum / values.length;
                const min = Math.min(...values);
                const max = Math.max(...values);
                text += `- Column "${col}" (Numeric): Min=${min}, Max=${max}, Avg=${avg.toFixed(2)}, Sum=${sum}\n`;
              } else if (uniqueValues.size <= 100) {
                const freq: Record<string, number> = {};
                values.forEach(v => {
                  const s = String(v);
                  freq[s] = (freq[s] || 0) + 1;
                });
                text += `- Column "${col}" (Categorical): ${uniqueValues.size} unique values.\n`;
                text += `  Frequencies: ${JSON.stringify(freq)}\n`;
              } else {
                text += `- Column "${col}": ${uniqueValues.size} unique values (Too many to list frequencies).\n`;
              }
            });
            text += `--- END OF SUMMARY ---\n\n`;
          }
          
          // Still provide a small sample for context
          const sampleLimit = 50;
          text += `Data Sample (First ${sampleLimit} records):\n`;
          text += JSON.stringify(jsonData.slice(0, sampleLimit)) + '\n';
        });
        return text;
      } catch (err) {
        console.error('Excel/CSV extraction error:', err);
        return 'Failed to extract text from spreadsheet.';
      }
    } else if (
      fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      file.name.endsWith('.docx')
    ) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        return result.value;
      } catch (err) {
        console.error('DOCX extraction error:', err);
        return 'Failed to extract text from DOCX.';
      }
    } else if (fileType.startsWith('text/') || file.name.endsWith('.md') || file.name.endsWith('.txt') || file.name.endsWith('.js') || file.name.endsWith('.ts') || file.name.endsWith('.tsx') || file.name.endsWith('.json')) {
      return await file.text();
    }
    
    return `[File: ${file.name}, Type: ${fileType}]`;
  };

  const activeProject = useMemo(() => 
    projects.find(p => p.id === activeProjectId), 
    [projects, activeProjectId]
  );

  // Auth listener
  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Fetch projects
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'projects'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
      setProjects(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'projects'));
  }, [user]);

  // Fetch sources for active project
  useEffect(() => {
    if (!user || !activeProjectId) {
      setSources([]);
      return;
    }
    const q = query(
      collection(db, `projects/${activeProjectId}/sources`),
      orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
      setSources(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Source)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, `projects/${activeProjectId}/sources`));
  }, [user, activeProjectId]);

  // Fetch chats
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'chats'),
      where('userId', '==', user.uid),
      orderBy('updatedAt', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
      setChats(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Chat)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'chats'));
  }, [user]);

  // Fetch messages for current chat
  useEffect(() => {
    if (!currentChatId) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, `chats/${currentChatId}/messages`),
      orderBy('createdAt', 'asc')
    );
    return onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, `chats/${currentChatId}/messages`));
  }, [currentChatId]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e?: React.FormEvent, customContent?: string, type: 'text' | 'image' = 'text') => {
    if (e) e.preventDefault();
    const content = customContent || input;
    if (!content.trim() || !user) return;

    let chatId = currentChatId;
    if (!chatId) {
      // Create new chat if none selected
      try {
        const chatDoc = await addDoc(collection(db, 'chats'), {
          title: content.slice(0, 50),
          userId: user.uid,
          projectId: activeProjectId || null,
          lastMessage: content,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        chatId = chatDoc.id;
        setCurrentChatId(chatId);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'chats');
        return;
      }
    }

    setInput('');
    setSelectedFile(null);
    setIsLoading(true);
    setIsProjectMenuOpen(false);
    setIsMoreMenuOpen(false);

    // Auto-detect image generation requests
    let finalType = type;
    const imageKeywords = [
      'create image', 'generate image', 'draw', 'make an image', 'show me an image of', 'paint',
      'give me images', 'show me images', 'generate images', 'create images', 'picture of', 'photo of'
    ];
    const lowerContent = content.toLowerCase();
    if (type === 'text' && (imageKeywords.some(kw => lowerContent.includes(kw)) || lowerContent.includes('image') || lowerContent.includes('images'))) {
      finalType = 'image';
    }

    try {
      // Add user message
      await addDoc(collection(db, `chats/${chatId}/messages`), {
        chatId,
        role: 'user',
        content,
        type: finalType,
        createdAt: serverTimestamp(),
      });

      // Update chat last message
      await updateDoc(doc(db, 'chats', chatId), {
        lastMessage: content,
        updatedAt: serverTimestamp(),
      });

      // AI Response
      if (finalType === 'image') {
        await generateImage(content, chatId);
      } else {
        await generateTextResponse(content, chatId, selectedFile, messages);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `chats/${chatId}/messages`);
    } finally {
      setIsLoading(false);
    }
  };

  const generateTextResponse = async (prompt: string, chatId: string, file: File | null, history: Message[]) => {
    try {
      if (!apiKey) {
        throw new Error("Gemini API Key is missing. Please check your environment variables.");
      }

      const contents: any[] = [];

      // Add current message parts
      const currentParts: any[] = [{ text: prompt }];

      if (file) {
        const supportedMimeTypes = [
          'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif',
          'video/mp4', 'video/mpeg', 'video/mov', 'video/avi', 'video/x-flv', 'video/mpg', 'video/webm', 'video/wmv', 'video/3gpp',
          'audio/wav', 'audio/mp3', 'audio/aiff', 'audio/aac', 'audio/ogg', 'audio/flac',
          'application/pdf', 'text/plain', 'text/csv', 'text/html', 'text/md', 'application/x-javascript', 'text/javascript', 'application/x-python', 'text/x-python', 'text/css'
        ];

        if (supportedMimeTypes.includes(file.type)) {
          const reader = new FileReader();
          const fileContent = await new Promise<string>((resolve) => {
            reader.onload = (e) => resolve(e.target?.result as string);
            reader.readAsDataURL(file);
          });
          const base64Data = fileContent.split(',')[1];
          currentParts.push({
            inlineData: {
              data: base64Data,
              mimeType: file.type || 'application/octet-stream'
            }
          });
        } else {
          // Extract text for unsupported types (like Excel)
          const extractedText = await extractTextFromFile(file);
          currentParts.push({ text: `[File Content: ${file.name}]\n${extractedText}` });
        }
      }

      // Add context from project sources if available
      const tools: any[] = [];
      if (activeProject) {
        const projectSources = sources.filter(s => s.projectId === activeProjectId);
        const urlSources = projectSources.filter(s => s.type === 'url' && s.url).map(s => s.url);
        const fileSources = projectSources.filter(s => s.type === 'file' && s.content);
        
        let sourcesContext = `The user is working on project "${activeProject.name}".\n`;
        
        if (urlSources.length > 0) {
          tools.push({ urlContext: {} });
          sourcesContext += `Relevant URLs: ${urlSources.join(', ')}.\n`;
        }
        
        if (fileSources.length > 0) {
          sourcesContext += `Project Files:\n`;
          fileSources.forEach(s => {
            sourcesContext += `--- File: ${s.name} ---\n${s.content}\n\n`;
          });
        }

        if (projectSources.length > 0) {
          currentParts.unshift({ text: sourcesContext });
        }
      }

      // Process history to ensure alternating roles
      history.forEach(msg => {
        const role = msg.role === 'user' ? 'user' : 'model';
        if (contents.length > 0 && contents[contents.length - 1].role === role) {
          contents[contents.length - 1].parts.push({ text: msg.content });
        } else {
          contents.push({
            role,
            parts: [{ text: msg.content }]
          });
        }
      });

      // Append current message
      if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
        // Merge current prompt into the last user message if history ended with user
        contents[contents.length - 1].parts.push(...currentParts);
      } else {
        contents.push({
          role: 'user',
          parts: currentParts
        });
      }

      const generateWithRetry = async (params: any, maxRetries = 3) => {
        let lastError: any;
        for (let i = 0; i < maxRetries; i++) {
          try {
            return await ai.models.generateContent(params);
          } catch (err: any) {
            lastError = err;
            const isRetryable = err?.status === 'UNAVAILABLE' || err?.message?.includes('503') || err?.message?.includes('high demand');
            if (isRetryable && i < maxRetries - 1) {
              const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
              await new Promise(resolve => setTimeout(resolve, delay));
              continue;
            }
            throw err;
          }
        }
        throw lastError;
      };

      const response = await generateWithRetry({
        model: "gemini-3-flash-preview",
        contents,
        config: {
          systemInstruction: `You are Intellect AI, a powerful and helpful assistant integrated into a project-centric workspace. 
          
          Current Project: ${activeProject?.name || 'None'}
          
          Your capabilities:
          1. Project Awareness: You have access to project sources (URLs, files). Use them to provide accurate, project-specific answers.
          2. Document Analysis: When a user uploads a file, analyze its content thoroughly.
          3. Image Generation: You can generate images if asked.
          4. Data Visualization: When the user uploads an Excel or CSV file, provide a summarized report based on the columns present.
             CRITICAL: You must be 100% accurate. Use the "DATA SUMMARY (Programmatically Calculated)" block provided in the context.
             - This summary contains exact counts (Frequencies) and numeric statistics (Sum, Avg, Min, Max) calculated by the system.
             - DO NOT attempt to count the "Data Sample" yourself; use the pre-calculated "Frequencies" for counts.
             - If the user asks for "Delhi", look for "Delhi" in the "Frequencies" JSON of the relevant column.
             - If you see "Delhi": 103 in the summary, you MUST report 103.
             - If the data is truncated or a column has too many unique values to list, inform the user.
             If appropriate, also suggest a chart to visualize the data.
             To suggest a chart, use the exact numbers from the "DATA SUMMARY".
             To suggest a chart, include a JSON block at the end of your response in the following format:
             \`\`\`json
             {
               "chart": {
                 "type": "bar" | "line" | "pie" | "area",
                 "title": "Chart Title",
                 "xAxisKey": "column_name_for_x",
                 "yAxisKey": "column_name_for_y",
                 "data": [
                   { "column_name_for_x": "value", "column_name_for_y": 123 },
                   ...
                 ]
               }
             }
             \`\`\`
             Only include the JSON block if a chart is truly helpful. Ensure the data is summarized and not too large (max 20 data points).
             Always double-check your math before outputting the JSON.
          
          Guidelines:
          - Be concise but insightful.
          - Use Markdown for formatting.
          - If a question is about the project, refer to the provided sources and context.
          - NEVER output tool-calling JSON like {"action": "dalle.text2im", ...}. Just use natural language.`,
          tools: tools.length > 0 ? tools : undefined,
        },
      });
      
      let text = response.text || "I'm sorry, I couldn't generate a response.";
      let chartData = undefined;

      // Extract chart JSON if present
      const chartMatch = text.match(/```json\n([\s\S]*?)\n```/);
      if (chartMatch) {
        try {
          const json = JSON.parse(chartMatch[1]);
          if (json.chart) {
            chartData = json.chart;
            // Remove the JSON block from the displayed text
            text = text.replace(chartMatch[0], '').trim();
          }
        } catch (e) {
          console.error("Failed to parse chart JSON", e);
        }
      }

      // Check if AI outputted a tool-calling JSON for image generation (fallback)
      if (text.includes('"action": "dalle.text2im"') || text.includes('"prompt":')) {
        try {
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const jsonObj = JSON.parse(jsonMatch[0]);
            const imagePrompt = typeof jsonObj.action_input === 'string' 
              ? JSON.parse(jsonObj.action_input).prompt 
              : (jsonObj.action_input?.prompt || jsonObj.prompt);
            
            if (imagePrompt) {
              await generateImage(imagePrompt, chatId);
              return;
            }
          }
        } catch (e) {
          console.warn("Failed to parse AI JSON response:", e);
        }
      }

      await addDoc(collection(db, `chats/${chatId}/messages`), {
        chatId,
        role: 'model',
        content: text,
        type: chartData ? 'chart' : 'text',
        chartData,
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'chats', chatId), {
        lastMessage: text,
        updatedAt: serverTimestamp(),
      });

      if (isVoiceEnabled) {
        await playTTS(text);
      }
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `chats/${chatId}/messages`);
    }
  };

  const generateImage = async (prompt: string, chatId: string) => {
    // Clean up prompt if it contains keywords
    const cleanPrompt = prompt.replace(/^(create image|generate image|draw|make an image|show me an image of|paint|give me images|show me images|generate images|create images|picture of|photo of)\s*:?\s*/i, '').trim();

    try {
      if (!apiKey) {
        throw new Error("Gemini API Key is missing. Please check your environment variables.");
      }

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [{ text: cleanPrompt }],
        },
      });

      let imageUrl = '';
      const parts = response.candidates?.[0]?.content?.parts;
      if (parts) {
        for (const part of parts) {
          if (part.inlineData) {
            imageUrl = `data:image/png;base64,${part.inlineData.data}`;
            break;
          }
        }
      }

      if (imageUrl) {
        await addDoc(collection(db, `chats/${chatId}/messages`), {
          chatId,
          role: 'model',
          content: `Generated image for: ${cleanPrompt}`,
          type: 'image',
          imageUrl,
          createdAt: serverTimestamp(),
        });

        if (isVoiceEnabled) {
          await playTTS(`I've generated an image for ${cleanPrompt}`);
        }
      } else {
        throw new Error('No image data received from the model.');
      }
    } catch (err: any) {
      console.error(err);
      const isQuotaError = err?.message?.includes('429') || err?.message?.includes('quota') || err?.status === 'RESOURCE_EXHAUSTED';
      
      if (isQuotaError) {
        // Fallback to a placeholder image for demo purposes when quota is exceeded
        const fallbackImageUrl = `https://picsum.photos/seed/${encodeURIComponent(cleanPrompt)}/1024/1024`;
        
        await addDoc(collection(db, `chats/${chatId}/messages`), {
          chatId,
          role: 'model',
          content: `Note: Gemini API quota exceeded for image generation. Showing a relevant placeholder for: "${cleanPrompt}"`,
          type: 'image',
          imageUrl: fallbackImageUrl,
          createdAt: serverTimestamp(),
        });

        if (isVoiceEnabled) {
          await playTTS("I've reached my image generation limit for now, so I'm showing you a placeholder image instead.");
        }
        return;
      }

      const errorMessage = err instanceof Error ? err.message : "Failed to generate image.";
      await addDoc(collection(db, `chats/${chatId}/messages`), {
        chatId,
        role: 'model',
        content: `Error: ${errorMessage}`,
        type: 'text',
        createdAt: serverTimestamp(),
      });
    }
  };

  const playTTS = async (text: string) => {
    try {
      if (!apiKey) return;
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const binaryString = atob(base64Audio);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        // Check for WAV header (RIFF)
        const isWav = binaryString.startsWith('RIFF');

        if (isWav) {
          const blob = new Blob([bytes], { type: 'audio/wav' });
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          await audio.play();
        } else {
          // Assume raw PCM 16-bit 24000Hz
          const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
          const pcmData = new Int16Array(bytes.buffer);
          const floatData = new Float32Array(pcmData.length);
          for (let i = 0; i < pcmData.length; i++) {
            floatData[i] = pcmData[i] / 32768.0;
          }
          const buffer = audioContext.createBuffer(1, floatData.length, 24000);
          buffer.getChannelData(0).set(floatData);
          const source = audioContext.createBufferSource();
          source.buffer = buffer;
          source.connect(audioContext.destination);
          source.start();
        }
      }
    } catch (err) {
      console.error('TTS Error:', err);
    }
  };

  const handleCreateProject = async () => {
    if (!newProjectName.trim() || !user) return;
    try {
      await addDoc(collection(db, 'projects'), {
        name: newProjectName,
        userId: user.uid,
        createdAt: serverTimestamp(),
      });
      setNewProjectName('');
      setIsCreatingProject(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'projects');
    }
  };

  const handleRenameProject = async (id: string, newName: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'projects', id), {
        name: newName,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${id}`);
    }
  };

  const handleDeleteProject = async (id: string) => {
    if (!user) return;
    if (!confirm('Are you sure you want to delete this project? All associated chats and sources will remain but be unlinked.')) return;
    try {
      await deleteDoc(doc(db, 'projects', id));
      if (activeProjectId === id) setActiveProjectId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${id}`);
    }
  };

  const handleAddSource = async (name: string, type: Source['type'], url?: string, file?: File) => {
    if (!user || !activeProjectId) return;
    try {
      let content = '';
      if (file) {
        content = await extractTextFromFile(file);
      }

      await addDoc(collection(db, `projects/${activeProjectId}/sources`), {
        name,
        type,
        url: url || null,
        content: content || null,
        projectId: activeProjectId,
        userId: user.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${activeProjectId}/sources`);
    }
  };

  const handleDeleteSource = async (id: string) => {
    if (!user || !activeProjectId) return;
    if (!confirm('Are you sure you want to delete this source?')) return;
    try {
      await deleteDoc(doc(db, `projects/${activeProjectId}/sources`, id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${activeProjectId}/sources/${id}`);
    }
  };

  const handleDeleteChat = async (id: string) => {
    if (!confirm('Are you sure you want to delete this chat?')) return;
    try {
      await deleteDoc(doc(db, 'chats', id));
      if (currentChatId === id) setCurrentChatId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `chats/${id}`);
    }
  };

  const handleRenameChat = async (id: string, newTitle: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'chats', id), {
        title: newTitle,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${id}`);
    }
  };

  const startRecording = async () => {
    try {
      if (!apiKey) {
        throw new Error("Gemini API Key is missing.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setIsLoading(true);
        try {
          const reader = new FileReader();
          const base64Audio = await new Promise<string>((resolve) => {
            reader.onload = (e) => resolve((e.target?.result as string).split(',')[1]);
            reader.readAsDataURL(blob);
          });

          const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: {
              parts: [
                { text: "Transcribe this audio accurately. Only return the transcription text." },
                { inlineData: { data: base64Audio, mimeType: 'audio/webm' } }
              ]
            }
          });
          
          const transcription = response.text;
          if (transcription) {
            setInput(transcription);
            // Automatically send the transcribed message
            handleSendMessage(undefined, transcription);
          }
        } catch (err: any) {
          console.error('Transcription error:', err);
          const isQuotaError = err?.message?.includes('429') || err?.message?.includes('quota') || err?.status === 'RESOURCE_EXHAUSTED';
          const errorMessage = isQuotaError 
            ? "Voice transcription limit reached. Please try again in a few minutes."
            : (err instanceof Error ? err.message : "Transcription failed.");
          
          if (currentChatId) {
            await addDoc(collection(db, `chats/${currentChatId}/messages`), {
              chatId: currentChatId,
              role: 'model',
              content: `Voice Error: ${errorMessage}`,
              type: 'text',
              createdAt: serverTimestamp(),
            });
          }
        } finally {
          setIsLoading(false);
          stream.getTracks().forEach(track => track.stop());
        }
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
    } catch (err) {
      console.error('Error accessing microphone:', err);
    }
  };

  const stopRecording = () => {
    mediaRecorder?.stop();
    setIsRecording(false);
  };

  const filteredChats = useMemo(() => {
    return chats.filter(c => 
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
      (!activeProjectId || c.projectId === activeProjectId)
    );
  }, [chats, searchQuery, activeProjectId]);

  if (!isAuthReady) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-zinc-950 text-white">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-zinc-950 text-white p-6">
        <div className="max-w-md w-full text-center space-y-8">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center">
              <Brain className="w-10 h-10 text-black" />
            </div>
          </div>
          <div className="space-y-2">
            <h1 className="text-4xl font-bold tracking-tight">Intellect AI</h1>
            <p className="text-zinc-400">Your intelligent workspace for ideas, projects, and conversations.</p>
          </div>
          <button 
            onClick={signIn}
            className="w-full py-4 bg-white text-black font-semibold rounded-xl hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3"
          >
            <LogIn className="w-5 h-5" />
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex bg-white text-zinc-900 overflow-hidden font-sans">
      {/* Sidebar */}
      <AnimatePresence initial={false}>
        {isSidebarOpen && (
          <motion.aside 
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 280, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            className="h-full bg-[#f9f9f9] border-r border-zinc-200 flex flex-col"
          >
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-lg">
                <div className="w-8 h-8 bg-zinc-900 rounded-lg flex items-center justify-center">
                  <Brain className="w-5 h-5 text-white" />
                </div>
                Intellect AI
              </div>
              <button onClick={() => setIsSidebarOpen(false)} className="p-2 hover:bg-zinc-200 rounded-lg text-zinc-500">
                <Layout className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 mb-4">
              <button 
                onClick={() => { setCurrentChatId(null); setActiveProjectId(null); }}
                className="w-full py-2.5 px-4 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl flex items-center justify-between transition-colors text-sm font-medium shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <Plus className="w-4 h-4" />
                  New chat
                </div>
                <span className="text-xs text-zinc-400">Ctrl + Shift + O</span>
              </button>
            </div>

            <div className="px-4 mb-6">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input 
                  type="text" 
                  placeholder="Search chats"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-white border border-zinc-200 rounded-lg py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-zinc-400"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-2 space-y-6 scrollbar-hide">
              {/* Projects */}
              <div>
                <div className="px-2 mb-2 flex items-center justify-between text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Projects
                  <button onClick={() => setIsCreatingProject(true)} className="hover:text-zinc-900">
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                
                {isCreatingProject && (
                  <div className="px-2 mb-2">
                    <div className="flex items-center gap-2 bg-white border border-zinc-200 p-2 rounded-lg shadow-sm">
                      <input 
                        autoFocus
                        value={newProjectName}
                        onChange={(e) => setNewProjectName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
                        className="bg-transparent text-sm w-full outline-none"
                        placeholder="Project name..."
                      />
                      <button onClick={handleCreateProject}><Check className="w-4 h-4 text-green-600" /></button>
                      <button onClick={() => setIsCreatingProject(false)}><X className="w-4 h-4 text-red-600" /></button>
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  {projects.map(p => (
                    <div key={p.id} className="group relative">
                      <button 
                        onClick={() => { setActiveProjectId(p.id); setCurrentChatId(null); }}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors",
                          activeProjectId === p.id ? "bg-zinc-200 text-zinc-900 font-medium" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                        )}
                      >
                        <Folder className={cn("w-4 h-4", activeProjectId === p.id ? "text-zinc-900" : "text-zinc-400")} />
                        <span className="flex-1 text-left truncate">{p.name}</span>
                      </button>
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            const newName = prompt('Enter new project name:', p.name);
                            if (newName && newName !== p.name) handleRenameProject(p.id, newName);
                          }}
                          className="p-1 hover:text-zinc-900 text-zinc-400"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleDeleteProject(p.id); }}
                          className="p-1 hover:text-red-600 text-zinc-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Chats */}
              <div>
                <div className="px-2 mb-2 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Your chats
                </div>
                <div className="space-y-1">
                  {filteredChats.map(c => (
                    <div 
                      key={c.id}
                      className={cn(
                        "group relative flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer",
                        currentChatId === c.id ? "bg-zinc-200 text-zinc-900 font-medium" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                      )}
                      onClick={() => setCurrentChatId(c.id)}
                    >
                      <MessageSquare className="w-4 h-4 text-zinc-400 shrink-0" />
                      <span className="flex-1 truncate">{c.title}</span>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            const newTitle = prompt('Enter new chat title:', c.title);
                            if (newTitle && newTitle !== c.title) handleRenameChat(c.id, newTitle);
                          }}
                          className="p-1 hover:text-zinc-900 text-zinc-400"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleDeleteChat(c.id); }}
                          className="p-1 hover:text-red-600 text-zinc-400 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-200">
              <button 
                onClick={logOut}
                className="w-full flex items-center gap-3 px-3 py-2 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors text-sm"
              >
                <div className="w-6 h-6 rounded-full bg-zinc-200 flex items-center justify-center overflow-hidden">
                  {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : user.email?.[0].toUpperCase()}
                </div>
                <span className="flex-1 text-left truncate">{user.displayName || user.email}</span>
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative min-w-0">
        {/* Header */}
        <header className="h-14 border-b border-zinc-200 flex items-center justify-between px-4 bg-white/80 backdrop-blur-md z-10">
          <div className="flex items-center gap-4">
            {!isSidebarOpen && (
              <button onClick={() => setIsSidebarOpen(true)} className="p-2 hover:bg-zinc-100 rounded-lg text-zinc-500">
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div className="flex items-center gap-2 font-semibold text-zinc-900">
              Intellect AI
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1 px-3 py-1 bg-zinc-100 rounded-full text-xs font-medium text-zinc-600 border border-zinc-200">
              <Sparkles className="w-3 h-3 text-yellow-600" />
              Free offer
            </div>
            <button className="p-2 hover:bg-zinc-100 rounded-lg text-zinc-500">
              <HelpCircle className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          {!currentChatId && messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-8 max-w-4xl mx-auto">
              {activeProject ? (
                <div className="w-full space-y-8">
                  <div className="flex items-center justify-center gap-3 text-3xl font-bold tracking-tight text-zinc-900">
                    <Folder className="w-8 h-8 text-zinc-400" />
                    {activeProject.name}
                  </div>
                  
                  <div className="relative max-w-2xl mx-auto">
                    <div className="bg-white border border-zinc-200 rounded-3xl p-2 shadow-lg flex items-center gap-1">
                      <div className="relative">
                        <button 
                          onClick={() => setIsProjectMenuOpen(!isProjectMenuOpen)}
                          className="p-3 hover:bg-zinc-100 rounded-full text-zinc-500 transition-colors"
                        >
                          <Plus className="w-6 h-6" />
                        </button>
                        
                        <AnimatePresence>
                          {isProjectMenuOpen && (
                            <motion.div 
                              initial={{ opacity: 0, y: 10, scale: 0.95 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 10, scale: 0.95 }}
                              className="absolute bottom-full left-0 mb-4 w-64 bg-white border border-zinc-200 rounded-2xl shadow-2xl p-2 z-50 overflow-hidden"
                            >
                              <button onClick={() => fileInputRef.current?.click()} className="w-full flex items-center gap-3 p-3 hover:bg-zinc-100 rounded-xl text-sm transition-colors text-zinc-700">
                                <Paperclip className="w-4 h-4 text-zinc-400" />
                                Add photos & files
                              </button>
                              <button onClick={() => setInput("Create image: ")} className="w-full flex items-center gap-3 p-3 hover:bg-zinc-100 rounded-xl text-sm transition-colors text-zinc-700">
                                <ImageIcon className="w-4 h-4 text-zinc-400" />
                                Create image
                              </button>
                              <button onClick={() => setInput("Deep research: ")} className="w-full flex items-center gap-3 p-3 hover:bg-zinc-100 rounded-xl text-sm transition-colors text-zinc-700">
                                <Brain className="w-4 h-4 text-zinc-400" />
                                Deep research
                              </button>
                              <button onClick={() => setInput("Web search: ")} className="w-full flex items-center gap-3 p-3 hover:bg-zinc-100 rounded-xl text-sm transition-colors text-zinc-700">
                                <Globe className="w-4 h-4 text-zinc-400" />
                                Web search
                              </button>
                              
                              <div className="relative">
                                <button 
                                  onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                                  className="w-full flex items-center justify-between p-3 hover:bg-zinc-100 rounded-xl text-sm transition-colors text-zinc-700"
                                >
                                  <div className="flex items-center gap-3">
                                    <MoreHorizontal className="w-4 h-4 text-zinc-400" />
                                    More
                                  </div>
                                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                                </button>
                                
                                {isMoreMenuOpen && (
                                  <motion.div 
                                    initial={{ opacity: 0, x: 10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    className="absolute left-full top-0 ml-2 w-56 bg-white border border-zinc-200 rounded-2xl shadow-2xl p-2"
                                  >
                                    <button onClick={() => setInput("Study and learn: ")} className="w-full flex items-center gap-3 p-3 hover:bg-zinc-100 rounded-xl text-sm transition-colors text-zinc-700">
                                      <BookOpen className="w-4 h-4 text-zinc-400" />
                                      Study and learn
                                    </button>
                                    <button onClick={() => setInput("Canvas: ")} className="w-full flex items-center gap-3 p-3 hover:bg-zinc-100 rounded-xl text-sm transition-colors text-zinc-700">
                                      <Layout className="w-4 h-4 text-zinc-400" />
                                      Canvas
                                    </button>
                                    <button onClick={() => setInput("Quizzes: ")} className="w-full flex items-center gap-3 p-3 hover:bg-zinc-100 rounded-xl text-sm transition-colors text-zinc-700">
                                      <Sparkles className="w-4 h-4 text-zinc-400" />
                                      Quizzes
                                    </button>
                                  </motion.div>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      <input 
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                        placeholder={`New chat in ${activeProject.name}`}
                        className="flex-1 bg-transparent border-none outline-none py-4 px-2 text-lg text-zinc-900"
                      />
                      
                      <div className="flex items-center gap-1 pr-2">
                        <button onClick={isRecording ? stopRecording : startRecording} className={cn("p-2 rounded-full", isRecording ? "bg-red-100 text-red-600" : "text-zinc-400 hover:bg-zinc-100")}>
                          <Mic className="w-5 h-5" />
                        </button>
                        <button className="p-2 text-zinc-400 hover:bg-zinc-100 rounded-full">
                          <Sparkles className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Tabs Section */}
                  <div className="max-w-3xl mx-auto space-y-6">
                    <div className="flex items-center gap-4 border-b border-zinc-100 pb-2">
                      <button 
                        onClick={() => setProjectTab('chats')}
                        className={cn(
                          "px-4 py-2 text-sm font-medium transition-colors relative",
                          projectTab === 'chats' ? "text-zinc-900" : "text-zinc-400 hover:text-zinc-600"
                        )}
                      >
                        Chats
                        {projectTab === 'chats' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-zinc-900" />}
                      </button>
                      <button 
                        onClick={() => setProjectTab('sources')}
                        className={cn(
                          "px-4 py-2 text-sm font-medium transition-colors relative",
                          projectTab === 'sources' ? "text-zinc-900" : "text-zinc-400 hover:text-zinc-600"
                        )}
                      >
                        Sources
                        {projectTab === 'sources' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-zinc-900" />}
                      </button>
                      <div className="flex-1" />
                      <div className="flex items-center gap-4 text-xs text-zinc-400">
                        <button className="flex items-center gap-1 hover:text-zinc-600">Newest <ChevronDown className="w-3 h-3" /></button>
                        <button className="flex items-center gap-1 hover:text-zinc-600">All <ChevronDown className="w-3 h-3" /></button>
                      </div>
                    </div>

                    {projectTab === 'chats' ? (
                      <div className="space-y-2">
                        {chats.filter(c => c.projectId === activeProjectId).length > 0 ? (
                          chats.filter(c => c.projectId === activeProjectId).map(c => (
                            <button 
                              key={c.id}
                              onClick={() => setCurrentChatId(c.id)}
                              className="w-full flex items-center justify-between p-4 bg-white border border-zinc-100 rounded-2xl hover:border-zinc-300 transition-all text-left"
                            >
                              <div className="flex items-center gap-4">
                                <div className="w-10 h-10 bg-zinc-50 rounded-xl flex items-center justify-center">
                                  <MessageSquare className="w-5 h-5 text-zinc-400" />
                                </div>
                                <div>
                                  <div className="font-medium text-zinc-900">{c.title}</div>
                                  <div className="text-xs text-zinc-400">{format(c.updatedAt?.toDate() || new Date(), 'MMM d, h:mm a')}</div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const newTitle = prompt('Enter new chat title:', c.title);
                                    if (newTitle && newTitle !== c.title) handleRenameChat(c.id, newTitle);
                                  }}
                                  className="p-2 hover:bg-zinc-100 rounded-lg text-zinc-400 hover:text-zinc-900 transition-colors"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button 
                                  onClick={(e) => { e.stopPropagation(); handleDeleteChat(c.id); }}
                                  className="p-2 hover:bg-zinc-100 rounded-lg text-zinc-400 hover:text-red-600 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                                <ChevronRight className="w-4 h-4 text-zinc-300" />
                              </div>
                            </button>
                          ))
                        ) : (
                          <div className="text-zinc-400 text-sm py-12 text-center">
                            Chats in {activeProject.name} will live here
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {sources.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {sources.map(s => (
                              <div 
                                key={s.id}
                                className="flex items-center justify-between p-4 bg-white border border-zinc-100 rounded-2xl hover:border-zinc-300 transition-all group"
                              >
                                <div className="flex items-center gap-4">
                                  <div className="w-10 h-10 bg-zinc-50 rounded-xl flex items-center justify-center">
                                    {s.type === 'file' && <Paperclip className="w-5 h-5 text-zinc-400" />}
                                    {s.type === 'url' && <Globe className="w-5 h-5 text-zinc-400" />}
                                    {s.type === 'slack' && <Slack className="w-5 h-5 text-zinc-400" />}
                                    {s.type === 'github' && <Github className="w-5 h-5 text-zinc-400" />}
                                    {s.type === 'drive' && <Database className="w-5 h-5 text-zinc-400" />}
                                    {s.type === 'link' && <Link className="w-5 h-5 text-zinc-400" />}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-medium text-zinc-900 truncate max-w-[150px]">{s.name}</div>
                                    <div className="text-[10px] text-zinc-400 uppercase tracking-wider">{s.type}</div>
                                  </div>
                                </div>
                                <button 
                                  onClick={() => handleDeleteSource(s.id)}
                                  className="p-2 text-zinc-300 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-all"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                            <button 
                              onClick={() => setIsAddSourcesModalOpen(true)}
                              className="flex items-center justify-center gap-3 p-4 border-2 border-dashed border-zinc-100 rounded-2xl hover:border-zinc-300 hover:bg-zinc-50 transition-all text-zinc-400 hover:text-zinc-600"
                            >
                              <Plus className="w-5 h-5" />
                              <span className="text-sm font-medium">Add source</span>
                            </button>
                          </div>
                        ) : (
                          <div className="border-2 border-dashed border-zinc-100 rounded-[32px] p-12 flex flex-col items-center justify-center space-y-6">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-white border border-zinc-100 rounded-xl shadow-sm flex items-center justify-center">
                                <img src="https://picsum.photos/seed/slack/40/40" className="w-6 h-6 rounded" alt="" referrerPolicy="no-referrer" />
                              </div>
                              <div className="w-10 h-10 bg-white border border-zinc-100 rounded-xl shadow-sm flex items-center justify-center">
                                <img src="https://picsum.photos/seed/drive/40/40" className="w-6 h-6 rounded" alt="" referrerPolicy="no-referrer" />
                              </div>
                              <div className="w-10 h-10 bg-white border border-zinc-100 rounded-xl shadow-sm flex items-center justify-center">
                                <Paperclip className="w-5 h-5 text-zinc-400" />
                              </div>
                            </div>
                            <div className="space-y-2 text-center">
                              <h3 className="text-lg font-semibold text-zinc-900">Give Intellect AI more context</h3>
                              <p className="text-sm text-zinc-500 max-w-sm mx-auto">
                                Upload sources, link drives, or connect apps like Slack to give Intellect AI deeper context about your project.
                              </p>
                            </div>
                            <button 
                              onClick={() => setIsAddSourcesModalOpen(true)}
                              className="px-6 py-2 bg-zinc-900 text-white rounded-full text-sm font-medium hover:bg-zinc-800 transition-colors"
                            >
                              Add
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="w-16 h-16 bg-zinc-100 rounded-3xl flex items-center justify-center border border-zinc-200">
                    <Brain className="w-10 h-10 text-zinc-900" />
                  </div>
                  <h2 className="text-3xl font-bold tracking-tight text-zinc-900">How can I help you today?</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl">
                    {[
                      { icon: BookOpen, label: "Study and learn", desc: "Get help with complex topics" },
                      { icon: Code, label: "Write code", desc: "Debug or generate scripts" },
                      { icon: Globe, label: "Web search", desc: "Find real-time information" },
                      { icon: ImageIcon, label: "Create image", desc: "Generate visual concepts" }
                    ].map((item, i) => (
                      <button 
                        key={i}
                        onClick={() => setInput(item.label)}
                        className="p-4 bg-white border border-zinc-200 rounded-2xl text-left hover:border-zinc-400 transition-all group shadow-sm"
                      >
                        <item.icon className="w-5 h-5 mb-2 text-zinc-400 group-hover:text-zinc-900 transition-colors" />
                        <div className="font-medium text-sm text-zinc-900">{item.label}</div>
                        <div className="text-xs text-zinc-500">{item.desc}</div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-8 px-4 space-y-8">
              {messages.map((m, i) => (
                <div key={m.id || i} className={cn("flex gap-4", m.role === 'user' ? "justify-end" : "justify-start")}>
                  {m.role === 'model' && (
                    <div className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center shrink-0 border border-zinc-200">
                      <Brain className="w-4 h-4 text-zinc-900" />
                    </div>
                  )}
                  <div className={cn(
                    "max-w-[85%] rounded-2xl px-4 py-3",
                    m.role === 'user' ? "bg-zinc-100 text-zinc-900" : "bg-transparent text-zinc-700"
                  )}>
                    {m.type === 'image' && m.imageUrl ? (
                      <div className="space-y-2">
                        <img src={m.imageUrl} alt="Generated" className="rounded-lg max-w-full h-auto border border-zinc-200" />
                        <p className="text-sm italic text-zinc-400">{m.content}</p>
                      </div>
                    ) : m.type === 'chart' && m.chartData ? (
                      <div className="space-y-2">
                        <div className="prose prose-sm max-w-none">
                          <Markdown>{m.content}</Markdown>
                        </div>
                        <ChartRenderer chartData={m.chartData} />
                      </div>
                    ) : (
                      <div className="prose prose-sm max-w-none">
                        <Markdown>{m.content}</Markdown>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex gap-4 justify-start animate-pulse">
                  <div className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center shrink-0">
                    <Brain className="w-4 h-4 text-zinc-300" />
                  </div>
                  <div className="bg-zinc-50 rounded-2xl px-4 py-3 w-24 h-10" />
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        {(!activeProject || projectTab === 'chats' || currentChatId) && (
          <div className="p-4 bg-gradient-to-t from-white via-white to-transparent">
            <div className="max-w-3xl mx-auto">
              <form 
                onSubmit={handleSendMessage}
                className="relative bg-white border border-zinc-200 rounded-3xl p-2 shadow-xl focus-within:border-zinc-400 transition-colors"
              >
                <div className="flex items-center gap-1 px-2">
                  <button 
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 hover:bg-zinc-100 rounded-full text-zinc-400 transition-colors"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setSelectedFile(file);
                        setInput(`Analyze file: ${file.name}`);
                      }
                    }}
                  />
                  {selectedFile && (
                    <div className="absolute bottom-full left-0 mb-2 p-2 bg-zinc-100 rounded-lg flex items-center gap-2 text-xs text-zinc-600 border border-zinc-200">
                      <Paperclip className="w-3 h-3" />
                      <span className="truncate max-w-[150px]">{selectedFile.name}</span>
                      <button onClick={() => setSelectedFile(null)} className="p-1 hover:bg-zinc-200 rounded-full">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  <textarea 
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={activeProject ? `Message in ${activeProject.name}` : "Message Intellect AI..."}
                    className="flex-1 bg-transparent border-none outline-none py-3 px-2 text-sm resize-none scrollbar-hide max-h-40 text-zinc-900"
                  />
                  <div className="flex items-center gap-1">
                    <button 
                      type="button"
                      onClick={() => setIsVoiceEnabled(!isVoiceEnabled)}
                      className={cn(
                        "p-2 rounded-full transition-colors",
                        isVoiceEnabled ? "bg-zinc-100 text-zinc-900" : "text-zinc-400 hover:bg-zinc-100"
                      )}
                      title={isVoiceEnabled ? "Disable Voice" : "Enable Voice"}
                    >
                      {isVoiceEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                    </button>
                    <button 
                      type="button"
                      onClick={() => handleSendMessage(undefined, input, 'image')}
                      className="p-2 hover:bg-zinc-100 rounded-full text-zinc-400 transition-colors"
                      title="Generate Image"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>
                    <button 
                      type="button"
                      onClick={isRecording ? stopRecording : startRecording}
                      className={cn(
                        "p-2 rounded-full transition-colors",
                        isRecording ? "bg-red-100 text-red-600 animate-pulse" : "hover:bg-zinc-100 text-zinc-400"
                      )}
                    >
                      <Mic className="w-5 h-5" />
                    </button>
                    <button 
                      type="submit"
                      disabled={!input.trim() || isLoading}
                      className={cn(
                        "p-2 rounded-full transition-all",
                        input.trim() && !isLoading ? "bg-zinc-900 text-white" : "text-zinc-300"
                      )}
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </form>
              <p className="text-[10px] text-zinc-400 text-center mt-3">
                Intellect AI can make mistakes. Check important info.
              </p>
            </div>
          </div>
        )}
      </main>

      <AddSourcesModal 
        isOpen={isAddSourcesModalOpen} 
        onClose={() => setIsAddSourcesModalOpen(false)} 
        projectName={activeProject?.name || 'Project'} 
        onAddSource={handleAddSource}
      />
    </div>
  );
}
