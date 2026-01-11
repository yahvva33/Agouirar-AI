import { GoogleGenAI, GenerateContentResponse, Chat } from "@google/genai";
import { GeminiModelId, Attachment } from "../types";

// Initialize the client strictly as requested
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

interface SendMessageOptions {
  modelId: GeminiModelId;
  history: { role: string; parts: { text?: string; inlineData?: any }[] }[];
  message: string;
  attachments?: Attachment[];
  useGrounding?: boolean;
  systemInstruction?: string;
}

export const streamGeminiResponse = async (
  options: SendMessageOptions,
  onChunk: (text: string, groundingMetadata?: any) => void
): Promise<string> => {
  const { modelId, history, message, attachments, useGrounding, systemInstruction } = options;

  try {
    const config: any = {
      systemInstruction: systemInstruction,
    };

    // Configure tools if grounding is requested
    if (useGrounding) {
      config.tools = [{ googleSearch: {} }];
    }

    // Prepare the chat
    // Note: The new SDK manages history differently in stateful chats, 
    // but for a stateless "continuation" or robust control, we often pass full history or use chat.sendMessage.
    // Here we will use ai.chats.create to maintain a session context if we were persisting the object,
    // but since we are rebuilding from React state, we pass the 'history' prop to initialize the chat.
    
    // Map internal history format to GenAI SDK format
    const chatHistory = history.map(h => ({
      role: h.role,
      parts: h.parts
    }));

    const chat: Chat = ai.chats.create({
      model: modelId,
      config,
      history: chatHistory
    });

    // Construct the current user message parts
    const parts: any[] = [{ text: message }];
    
    if (attachments && attachments.length > 0) {
      attachments.forEach(att => {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.data
          }
        });
      });
    }

    // Call stream
    // Note: chat.sendMessageStream takes { message: string | Part[] } 
    // but if we have mixed content (text + image) in the new message, we pass it correctly.
    // The SDK guidance says `sendMessageStream` accepts `message` parameter.
    
    // If we have only text, pass string. If mixed, pass parts structure?
    // Actually, looking at docs: `chat.sendMessageStream({ message: "..." })`
    // If we have images, we might need to pass the parts array as the message if supported, 
    // or use `generateContentStream` with full context if `chat` doesn't support multimodal inputs in `sendMessage`.
    // However, standard `sendMessage` usually supports strings.
    // Let's try passing the complex structure if attachments exist.
    
    let streamResult;
    
    // The chat object is easier for text-only history. 
    // If we have attachments, it's safer to use the parts array in the message content.
    if (attachments && attachments.length > 0) {
       streamResult = await chat.sendMessageStream({ 
         message: parts as any // Casting because SDK types can be strict but runtime supports parts
       });
    } else {
       streamResult = await chat.sendMessageStream({ message: message });
    }

    let fullText = "";
    
    for await (const chunk of streamResult) {
      const c = chunk as GenerateContentResponse;
      if (c.text) {
        fullText += c.text;
        onChunk(c.text, c.candidates?.[0]?.groundingMetadata);
      }
    }

    return fullText;

  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};

export const getGeminiGreeting = async (modelId: GeminiModelId): Promise<string> => {
    try {
        const response = await ai.models.generateContent({
            model: modelId,
            contents: "Introduce yourself as Agouirar AI in one short, witty sentence.",
            config: {
                temperature: 0.8
            }
        });
        return response.text || "Hello! I am Agouirar AI, ready to assist.";
    } catch (e) {
        return "Hello! I am Agouirar AI.";
    }
}

export const generateChatTitle = async (
  userText: string,
  botText: string
): Promise<string> => {
  try {
    const prompt = `Generate a concise, engaging title (3-5 words) for a chat session starting with this interaction:
    User: ${userText.slice(0, 200)}
    AI: ${botText.slice(0, 200)}
    
    Return only the title text, no quotes.`;
    
    // Always use Flash for this lightweight metadata task
    const response = await ai.models.generateContent({
        model: GeminiModelId.FLASH, 
        contents: prompt
    });
    
    let title = response.text?.trim();
    if (title) {
        title = title.replace(/^["']+|["']+$/g, '');
    }
    return title || "";
  } catch (e) {
      console.warn("Failed to generate chat title", e);
      return "";
  }
}