import React, { useState, useRef, useEffect } from 'react';
import { Message, Role } from '../types';
import MarkdownRenderer from './ui/MarkdownRenderer';
import { Bot, User, Globe, Paperclip, Pencil, X, Check } from 'lucide-react';

interface ChatMessageProps {
  message: Message;
  onEditMessage?: (id: string, newText: string) => void;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ message, onEditMessage }) => {
  const isUser = message.role === Role.USER;
  const [isEditing, setIsEditing] = useState(false);
  const [editedText, setEditedText] = useState(message.text);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
        textareaRef.current.focus();
    }
  }, [isEditing]);

  const handleSave = () => {
    if (editedText.trim() !== message.text && onEditMessage) {
        onEditMessage(message.id, editedText);
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditedText(message.text);
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          handleSave();
      } else if (e.key === 'Escape') {
          handleCancel();
      }
  }

  return (
    <div className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'} mb-6 group`}>
      <div className={`flex max-w-4xl w-full ${isUser ? 'flex-row-reverse' : 'flex-row'} gap-4`}>
        
        {/* Avatar */}
        <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center shadow-lg 
          ${isUser ? 'bg-indigo-600' : 'bg-slate-700 border border-slate-600'}`}>
          {isUser ? (
            <User size={20} className="text-white" />
          ) : (
            <Bot size={20} className="text-blue-400" />
          )}
        </div>

        {/* Content Bubble */}
        <div className={`flex flex-col min-w-0 max-w-[85%] ${isUser ? 'items-end' : 'items-start'}`}>
          
          <div className={`relative px-6 py-4 rounded-2xl shadow-md overflow-hidden transition-all
            ${isUser 
              ? 'bg-indigo-600 text-white rounded-tr-sm' 
              : 'bg-slate-800 border border-slate-700 text-slate-200 rounded-tl-sm'
            }
            ${isEditing ? 'w-full ring-2 ring-indigo-400' : ''}
          `}>
            
            {/* Attachments */}
            {message.attachments && message.attachments.length > 0 && (
                <div className="flex gap-2 mb-3 overflow-x-auto pb-2">
                    {message.attachments.map((att, idx) => (
                        att.mimeType.startsWith('image/') ? (
                            <img key={idx} src={`data:${att.mimeType};base64,${att.data}`} alt="attachment" className="h-32 w-auto rounded-lg border border-white/20" />
                        ) : (
                            <div key={idx} className="flex items-center gap-2 bg-white/10 px-3 py-2 rounded-lg text-sm">
                                <Paperclip size={14} />
                                <span>File attachment</span>
                            </div>
                        )
                    ))}
                </div>
            )}

            {/* Text Content or Edit Form */}
            {isEditing ? (
                <div className="w-full min-w-[300px]">
                    <textarea 
                        ref={textareaRef}
                        value={editedText}
                        onChange={(e) => {
                            setEditedText(e.target.value);
                            e.target.style.height = 'auto';
                            e.target.style.height = e.target.scrollHeight + 'px';
                        }}
                        onKeyDown={handleKeyDown}
                        className="w-full bg-slate-800/50 text-white rounded p-2 focus:outline-none resize-none overflow-hidden mb-2 text-sm leading-relaxed"
                        rows={1}
                    />
                    <div className="flex justify-end gap-2 mt-2">
                        <button 
                            onClick={handleCancel}
                            className="p-1.5 rounded-md hover:bg-white/10 text-white/70 transition-colors"
                            title="Cancel"
                        >
                            <X size={16} />
                        </button>
                        <button 
                            onClick={handleSave}
                            className="px-3 py-1.5 bg-white text-indigo-600 rounded-md text-xs font-bold hover:bg-indigo-50 transition-colors flex items-center gap-1"
                            title="Save & Submit"
                        >
                            <Check size={14} />
                            Save
                        </button>
                    </div>
                </div>
            ) : (
                <div className={`${isUser ? 'text-white/90' : ''}`}>
                   <MarkdownRenderer content={message.text} />
                </div>
            )}

            {/* Loading Indicator */}
            {message.isStreaming && (
               <div className="mt-2 flex gap-1">
                 <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                 <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                 <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
               </div>
            )}
          </div>

          {/* Edit Button (Visible on hover for User messages) */}
          {isUser && !isEditing && onEditMessage && (
              <button 
                onClick={() => setIsEditing(true)}
                className="absolute -left-8 top-2 p-1.5 text-slate-500 hover:text-white bg-slate-800/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                title="Edit message"
              >
                  <Pencil size={12} />
              </button>
          )}

          {/* Metadata / Grounding Sources */}
          {message.groundingMetadata?.web && message.groundingMetadata.web.length > 0 && (
            <div className="mt-2 text-xs flex flex-wrap gap-2 text-slate-400 items-center pl-1">
                <Globe size={12} className="text-blue-400" />
                <span>Sources:</span>
                {message.groundingMetadata.web.map((source, idx) => (
                    <a 
                        key={idx} 
                        href={source.uri} 
                        target="_blank" 
                        rel="noreferrer"
                        className="bg-slate-800 border border-slate-700 px-2 py-1 rounded hover:bg-slate-700 hover:text-blue-300 transition-colors truncate max-w-[200px]"
                    >
                        {source.title || new URL(source.uri).hostname}
                    </a>
                ))}
            </div>
          )}

          {/* Timestamp */}
          <div className="mt-1 text-[10px] text-slate-500 font-mono opacity-0 group-hover:opacity-100 transition-opacity px-1">
            {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
             {message.text !== editedText && !isEditing && (
                 <span className="ml-2 text-slate-600 italic">(edited)</span>
             )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatMessage;