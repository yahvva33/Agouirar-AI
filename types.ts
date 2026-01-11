export enum Role {
  USER = 'user',
  MODEL = 'model',
  SYSTEM = 'system'
}

export interface Attachment {
  mimeType: string;
  data: string; // Base64
}

export interface Message {
  id: string;
  role: Role;
  text: string;
  attachments?: Attachment[];
  timestamp: number;
  isStreaming?: boolean;
  groundingMetadata?: {
    web?: { uri: string; title: string }[];
  };
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  modelId: string;
  useGrounding: boolean;
}

export enum GeminiModelId {
  FLASH = 'gemini-3-flash-preview',
  PRO = 'gemini-3-pro-preview',
}

export const ModelConfig = {
  [GeminiModelId.FLASH]: {
    label: 'Agouirar Flash',
    description: 'Fast, efficient, and versatile.',
    icon: '⚡'
  },
  [GeminiModelId.PRO]: {
    label: 'Agouirar Pro',
    description: 'Deep reasoning and complex tasks.',
    icon: '🧠'
  }
};