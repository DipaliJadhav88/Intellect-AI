export type MessageRole = 'user' | 'model';
export type MessageType = 'text' | 'image';

export interface Message {
  id?: string;
  chatId: string;
  role: MessageRole;
  content: string;
  type?: MessageType | 'chart';
  imageUrl?: string;
  chartData?: {
    type: 'bar' | 'line' | 'pie' | 'area';
    data: any[];
    title: string;
    xAxisKey: string;
    yAxisKey: string;
  };
  createdAt: any;
}

export interface Chat {
  id: string;
  title: string;
  userId: string;
  projectId?: string;
  lastMessage?: string;
  updatedAt: any;
  createdAt: any;
}

export interface Project {
  id: string;
  name: string;
  userId: string;
  createdAt: any;
}

export interface Source {
  id: string;
  name: string;
  type: 'file' | 'url' | 'slack' | 'github' | 'drive' | 'link';
  projectId: string;
  userId: string;
  url?: string;
  content?: string;
  createdAt: any;
}
