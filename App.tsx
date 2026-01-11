import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Image as ImageIcon, Plus, Sparkles, Zap, Brain, Globe, Menu, X, Trash2, ChevronDown, Check, Eraser } from 'lucide-react';
import { GeminiModelId, Message, Role, ModelConfig, ChatSession, Attachment } from './types';
import { streamGeminiResponse, getGeminiGreeting, generateChatTitle } from './services/geminiService';
import ChatMessage from './components/ChatMessage';

const SYSTEM_INSTRUCTION = `You are Agouirar AI, a highly advanced, sophisticated, and helpful AI assistant. 
You are powered by Google's Gemini models. 
Your interface is designed with a "Nebula" aesthetic (deep blues, dark slate, clean typography).
Be concise but comprehensive. Use Markdown for formatting.
If asked about yourself, mention you are Agouirar AI, designed to be the ultimate digital companion.`;

function App() {
  // --- State ---
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>(GeminiModelId.FLASH);
  const [useGrounding, setUseGrounding] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Derived State ---
  const currentSession = sessions.find(s => s.id === currentSessionId);
  const messages = currentSession?.messages || [];

  // --- Effects ---
  
  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isProcessing]);

  // Initial Session
  useEffect(() => {
    if (sessions.length === 0) {
      createNewSession();
    }
  }, []);

  // --- Handlers ---

  const createNewSession = useCallback(async () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New Conversation',
      messages: [],
      createdAt: Date.now(),
      modelId: selectedModel,
      useGrounding: useGrounding
    };
    
    // Add initial greeting (simulated or fetched)
    const greetingText = "Greetings. I am Agouirar AI. How may I assist you today?";
    const initialMessage: Message = {
        id: 'init-' + Date.now(),
        role: Role.MODEL,
        text: greetingText,
        timestamp: Date.now()
    };
    newSession.messages.push(initialMessage);

    setSessions(prev => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    if (window.innerWidth < 1024) setIsSidebarOpen(false);
  }, [selectedModel, useGrounding]);

  const deleteSession = (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      setSessions(prev => {
          const filtered = prev.filter(s => s.id !== id);
          if (currentSessionId === id) {
              setCurrentSessionId(filtered[0]?.id || null);
          }
          return filtered;
      });
      if (sessions.length <= 1) {
          // If we deleted the last one, logic above sets current to null or undefined.
          // We might want to trigger createNewSession but that's async and depends on state.
          // Simplest is to just let the useEffect handle empty sessions if any, 
          // or manually trigger if filtered is empty.
      }
  };

  const handleClearChat = () => {
    if (!currentSessionId) return;

    const greetingText = "Greetings. I am Agouirar AI. How may I assist you today?";
    const initialMessage: Message = {
        id: 'init-' + Date.now(),
        role: Role.MODEL,
        text: greetingText,
        timestamp: Date.now()
    };

    setSessions(prev => prev.map(s => {
      if (s.id === currentSessionId) {
        return {
          ...s,
          messages: [initialMessage],
          title: 'New Conversation' // Reset title since context is gone
        };
      }
      return s;
    }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0]; // Single file for now to keep it simple
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        // Strip prefix (data:image/jpeg;base64,)
        const base64Data = base64String.split(',')[1];
        
        setAttachments(prev => [...prev, {
            mimeType: file.type,
            data: base64Data
        }]);
      };
      reader.readAsDataURL(file);
    }
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index: number) => {
      setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSend = async () => {
    if ((!input.trim() && attachments.length === 0) || isProcessing || !currentSessionId) return;

    const userMsgId = Date.now().toString();
    const userMessage: Message = {
      id: userMsgId,
      role: Role.USER,
      text: input,
      attachments: [...attachments], // Copy current attachments
      timestamp: Date.now()
    };

    // Optimistic update
    setSessions(prev => prev.map(s => {
      if (s.id === currentSessionId) {
        return {
          ...s,
          messages: [...s.messages, userMessage],
          // Update title if it's the first user message
          title: s.messages.length <= 1 ? (input.slice(0, 30) + (input.length > 30 ? '...' : '')) : s.title
        };
      }
      return s;
    }));

    setInput('');
    setAttachments([]);
    setIsProcessing(true);

    // Placeholder for bot response
    const botMsgId = (Date.now() + 1).toString();
    const botMessagePlaceholder: Message = {
      id: botMsgId,
      role: Role.MODEL,
      text: '',
      timestamp: Date.now(),
      isStreaming: true
    };

    setSessions(prev => prev.map(s => 
      s.id === currentSessionId ? { ...s, messages: [...s.messages, botMessagePlaceholder] } : s
    ));

    try {
      let accumulatedText = '';
      
      // Prepare history for API (exclude the optimistic messages we just added for the call itself if needed, 
      // but usually we want previous context + new message. 
      // The service expects history + new message.
      const conversationHistory = currentSession!.messages.map(m => ({
        role: m.role,
        parts: m.attachments && m.attachments.length > 0 
            ? [{ text: m.text }, ...m.attachments.map(a => ({ inlineData: { mimeType: a.mimeType, data: a.data } }))]
            : [{ text: m.text }]
      }));

      const finalResponseText = await streamGeminiResponse({
        modelId: selectedModel,
        history: conversationHistory,
        message: userMessage.text, // The text part of the new message
        attachments: userMessage.attachments, // The attachments of the new message
        useGrounding: useGrounding,
        systemInstruction: SYSTEM_INSTRUCTION
      }, (chunkText, groundingMetadata) => {
        accumulatedText += chunkText;
        setSessions(prev => prev.map(s => {
          if (s.id === currentSessionId) {
            return {
              ...s,
              messages: s.messages.map(m => 
                m.id === botMsgId 
                  ? { ...m, text: accumulatedText, groundingMetadata: groundingMetadata || m.groundingMetadata } 
                  : m
              )
            };
          }
          return s;
        }));
      });

      // Generate a better title if this was the first user interaction
      // We check if the session messages (before this update cycle fully settles/re-renders) had just the greeting.
      // Since `currentSession` is captured from render scope, it holds the state *before* we optimistically added the user message.
      // So if length is 1, this is the first real turn.
      if (currentSession && currentSession.messages.length === 1) {
          const textForTitle = userMessage.text || (userMessage.attachments?.length ? "Image analysis" : "New Chat");
          generateChatTitle(textForTitle, finalResponseText).then(newTitle => {
              if (newTitle) {
                  setSessions(prev => prev.map(s => 
                      s.id === currentSessionId ? { ...s, title: newTitle } : s
                  ));
              }
          });
      }

    } catch (error) {
      console.error("Error sending message:", error);
      setSessions(prev => prev.map(s => {
        if (s.id === currentSessionId) {
          return {
            ...s,
            messages: s.messages.map(m => 
              m.id === botMsgId ? { ...m, text: "**Error:** I encountered an issue processing your request. Please try again." } : m
            )
          };
        }
        return s;
      }));
    } finally {
      setIsProcessing(false);
      setSessions(prev => prev.map(s => {
        if (s.id === currentSessionId) {
            return {
                ...s,
                messages: s.messages.map(m => m.id === botMsgId ? { ...m, isStreaming: false } : m)
            };
        }
        return s;
      }));
    }
  };

  const handleEditMessage = async (messageId: string, newText: string) => {
    if (isProcessing || !currentSessionId) return;
    
    const session = sessions.find(s => s.id === currentSessionId);
    if (!session) return;

    const msgIndex = session.messages.findIndex(m => m.id === messageId);
    if (msgIndex === -1) return;

    // We keep messages up to the one being edited
    // And we update the text of that message
    const messageToEdit = session.messages[msgIndex];
    const updatedMessage = { ...messageToEdit, text: newText };
    
    // Discard everything after this message
    const newMessages = [...session.messages.slice(0, msgIndex), updatedMessage];

    // Update state
    setSessions(prev => prev.map(s => {
        if (s.id === currentSessionId) {
            return { ...s, messages: newMessages };
        }
        return s;
    }));

    setIsProcessing(true);

    // Prepare placeholder
    const botMsgId = (Date.now() + 1).toString();
    const botMessagePlaceholder: Message = {
      id: botMsgId,
      role: Role.MODEL,
      text: '',
      timestamp: Date.now(),
      isStreaming: true
    };

    setSessions(prev => prev.map(s => {
        if (s.id === currentSessionId) {
            return { ...s, messages: [...newMessages, botMessagePlaceholder] };
        }
        return s;
    }));

    // Generate new response
    try {
        // History is everything strictly BEFORE the edited message
        const conversationHistory = newMessages.slice(0, msgIndex).map(m => ({
            role: m.role,
            parts: m.attachments && m.attachments.length > 0 
                ? [{ text: m.text }, ...m.attachments.map(a => ({ inlineData: { mimeType: a.mimeType, data: a.data } }))]
                : [{ text: m.text }]
        }));

        await streamGeminiResponse({
            modelId: selectedModel,
            history: conversationHistory,
            message: newText,
            attachments: updatedMessage.attachments,
            useGrounding: useGrounding,
            systemInstruction: SYSTEM_INSTRUCTION
        }, (chunkText, groundingMetadata) => {
            setSessions(prev => prev.map(s => {
                if (s.id === currentSessionId) {
                    return {
                        ...s,
                        messages: s.messages.map(m => 
                            m.id === botMsgId 
                            ? { ...m, text: (m.text || '') + chunkText, groundingMetadata: groundingMetadata || m.groundingMetadata } 
                            : m
                        )
                    };
                }
                return s;
            }));
        });
    } catch (error) {
         console.error("Error regenerating message:", error);
         setSessions(prev => prev.map(s => {
            if (s.id === currentSessionId) {
                return {
                    ...s,
                    messages: s.messages.map(m => m.id === botMsgId ? { ...m, text: "**Error:** Could not regenerate response." } : m)
                };
            }
            return s;
        }));
    } finally {
        setIsProcessing(false);
        setSessions(prev => prev.map(s => {
            if (s.id === currentSessionId) {
                return {
                    ...s,
                    messages: s.messages.map(m => m.id === botMsgId ? { ...m, isStreaming: false } : m)
                };
            }
            return s;
        }));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-screen bg-slate-950 text-slate-200 overflow-hidden font-sans">
      
      {/* Sidebar Overlay for Mobile */}
      <div 
          className={`fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm transition-opacity duration-300 ease-in-out ${
            isSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          onClick={() => setIsSidebarOpen(false)}
      />

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-50 w-72 bg-slate-900 border-r border-slate-800 flex flex-col transition-transform duration-300 ease-in-out
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="p-5 flex items-center gap-3 border-b border-slate-800/50">
           <div className="w-8 h-8 rounded bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold font-mono">
             A
           </div>
           <span className="font-semibold text-xl tracking-tight text-white">Agouirar AI</span>
        </div>

        <div className="p-4">
          <button 
            onClick={createNewSession}
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-3 px-4 rounded-lg transition-all shadow-lg shadow-indigo-900/20 font-medium"
          >
            <Plus size={18} />
            <span>New Chat</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3 px-2">History</h3>
            {sessions.map(session => (
                <div 
                    key={session.id}
                    onClick={() => {
                        setCurrentSessionId(session.id);
                        if (window.innerWidth < 1024) setIsSidebarOpen(false);
                    }}
                    className={`group flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all border border-transparent
                        ${currentSessionId === session.id 
                            ? 'bg-slate-800 border-slate-700 text-white' 
                            : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}
                    `}
                >
                    <div className="truncate text-sm flex-1 mr-2">
                        {session.title}
                    </div>
                    <button 
                        onClick={(e) => deleteSession(e, session.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 transition-opacity"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            ))}
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-900/50">
            <div className="flex items-center gap-3 text-xs text-slate-500">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                <span>Systems Operational</span>
            </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative w-full h-full bg-[#0f172a] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
        
        {/* Header */}
        <header className="h-16 border-b border-slate-800 flex items-center justify-between px-4 lg:px-8 bg-slate-950/80 backdrop-blur-md z-10 relative">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-400 hover:text-white"
            >
              <Menu size={20} />
            </button>
            
            {/* Model Selector Dropdown */}
            <div className="relative">
                <button 
                    onClick={() => setIsModelMenuOpen(!isModelMenuOpen)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-800 transition-all group"
                >
                    <div className={`p-1.5 rounded-lg transition-colors ${selectedModel === GeminiModelId.FLASH ? 'bg-amber-500/10 text-amber-500' : 'bg-indigo-500/10 text-indigo-500'}`}>
                        {selectedModel === GeminiModelId.FLASH ? <Zap size={16} /> : <Brain size={16} />}
                    </div>
                    <div className="hidden sm:flex flex-col items-start text-left">
                        <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Model</span>
                        <span className="text-sm font-semibold text-slate-200 group-hover:text-white transition-colors">
                            {ModelConfig[selectedModel].label}
                        </span>
                    </div>
                    <ChevronDown size={14} className={`text-slate-500 ml-1 transition-transform duration-200 ${isModelMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isModelMenuOpen && (
                    <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsModelMenuOpen(false)}></div>
                        <div className="absolute top-full left-0 mt-2 w-72 sm:w-80 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl shadow-black/50 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100 ring-1 ring-white/10">
                            <div className="p-1.5 space-y-1">
                                {Object.values(GeminiModelId).map((id) => {
                                    const config = ModelConfig[id];
                                    const isSelected = selectedModel === id;
                                    return (
                                        <button
                                            key={id}
                                            onClick={() => {
                                                setSelectedModel(id);
                                                setIsModelMenuOpen(false);
                                            }}
                                            className={`w-full flex items-start gap-3 p-3 rounded-lg text-left transition-all border
                                                ${isSelected 
                                                    ? 'bg-slate-800 border-slate-700' 
                                                    : 'hover:bg-slate-800/50 border-transparent hover:border-slate-800'}
                                            `}
                                        >
                                            <div className={`mt-0.5 p-2 rounded-lg ${id === GeminiModelId.FLASH ? 'bg-amber-500/10 text-amber-500' : 'bg-indigo-500/10 text-indigo-500'}`}>
                                                {id === GeminiModelId.FLASH ? <Zap size={18} /> : <Brain size={18} />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className={`font-medium text-sm ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                                                        {config.label}
                                                    </span>
                                                    {isSelected && <Check size={14} className="text-indigo-400 shrink-0" />}
                                                </div>
                                                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                                                    {config.description}
                                                </p>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </>
                )}
            </div>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-3">
              {messages.length > 1 && (
                <button 
                  onClick={handleClearChat}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                  title="Clear conversation"
                >
                  <Eraser size={18} />
                </button>
              )}
              <button 
                onClick={() => setUseGrounding(!useGrounding)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${useGrounding 
                    ? 'bg-blue-500/10 border-blue-500/50 text-blue-400' 
                    : 'bg-slate-900 border-slate-700 text-slate-500 hover:border-slate-600'}`}
              >
                  <Globe size={14} />
                  <span className="hidden sm:inline">Grounding {useGrounding ? 'On' : 'Off'}</span>
                  <span className="sm:hidden">Web</span>
              </button>
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-8 scroll-smooth">
            {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center opacity-0 animate-[fadeIn_0.5s_ease-out_forwards]">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mb-6 shadow-2xl shadow-indigo-500/20">
                        <Sparkles className="text-white w-8 h-8" />
                    </div>
                    <h1 className="text-3xl font-bold text-white mb-2 tracking-tight">Agouirar AI</h1>
                    <p className="text-slate-400 max-w-md">
                        Your advanced intelligent companion. Ready to assist with reasoning, creativity, and analysis.
                    </p>
                </div>
            ) : (
                <div className="max-w-4xl mx-auto pb-4">
                    {messages.map(msg => (
                        <ChatMessage 
                            key={msg.id} 
                            message={msg} 
                            onEditMessage={!isProcessing ? handleEditMessage : undefined} 
                        />
                    ))}
                    <div ref={messagesEndRef} />
                </div>
            )}
        </div>

        {/* Input Area */}
        <div className="p-4 bg-slate-950 border-t border-slate-800">
            <div className="max-w-4xl mx-auto">
                
                {/* Attachment Previews */}
                {attachments.length > 0 && (
                    <div className="flex gap-3 mb-3 overflow-x-auto py-2">
                        {attachments.map((att, i) => (
                            <div key={i} className="relative group shrink-0">
                                <img src={`data:${att.mimeType};base64,${att.data}`} className="h-20 w-20 rounded-lg object-cover border border-slate-700" alt="preview" />
                                <button 
                                    onClick={() => removeAttachment(i)}
                                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
                                >
                                    <X size={12} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                <div className="relative flex items-end gap-2 bg-slate-900/80 p-2 rounded-xl border border-slate-800 shadow-xl focus-within:border-indigo-500/50 transition-colors">
                    <input 
                        type="file" 
                        ref={fileInputRef}
                        className="hidden" 
                        accept="image/*"
                        onChange={handleFileUpload}
                    />
                    <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="p-3 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded-lg transition-colors"
                        title="Attach image"
                    >
                        <ImageIcon size={20} />
                    </button>
                    
                    <textarea 
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Message Agouirar AI..."
                        className="w-full bg-transparent text-white placeholder-slate-500 text-sm p-3 focus:outline-none resize-none max-h-48 overflow-y-auto"
                        rows={1}
                        style={{ minHeight: '44px' }}
                    />
                    
                    <button 
                        onClick={handleSend}
                        disabled={(!input.trim() && attachments.length === 0) || isProcessing}
                        className={`p-3 rounded-lg transition-all duration-200 
                            ${(!input.trim() && attachments.length === 0) || isProcessing 
                                ? 'bg-slate-800 text-slate-600 cursor-not-allowed' 
                                : 'bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-600/20'
                            }`}
                    >
                        {isProcessing ? (
                           <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        ) : (
                           <Send size={20} />
                        )}
                    </button>
                </div>
                <div className="text-center mt-2">
                    <p className="text-[10px] text-slate-600">
                        Agouirar AI can make mistakes. Please verify important information.
                    </p>
                </div>
            </div>
        </div>

      </main>
    </div>
  );
}

export default App;