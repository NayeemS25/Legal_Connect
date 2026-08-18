'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { supabase } from '@/lib/supabase';

interface Message {
  id: string;
  type: 'user' | 'ai';
  content: string;
  timestamp: Date;
  document_id?: string;
  document_name?: string;
}

interface LegalQuestion {
  id: string;
  question: string;
  ai_answer: string | null;
  document_id: string | null;
  created_at: string;
  documents?: {
    document_name: string;
  } | null;
}

export default function QuestionsPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string>('');
  const [userName, setUserName] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sessionId] = useState(() => crypto.randomUUID());
  const [selectedDocument, setSelectedDocument] = useState<string | null>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [showDocumentPicker, setShowDocumentPicker] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    async function checkAuth() {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        router.push('/login');
        return;
      }

      setUserId(user.id);
      await fetchUserData(user.id);
      await fetchQuestionHistory(user.id);
      await fetchDocuments(user.id);
    }

    checkAuth();
  }, [router]);

  async function fetchUserData(id: string) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', id)
        .maybeSingle();

      if (error) {
        console.error('Error fetching user data:', error.message || error);
        return;
      }
      if (data) {
        setUserName(data.full_name);
      }
    } catch (error: any) {
      console.error('Error fetching user data:', error?.message || error);
    }
  }

  async function fetchQuestionHistory(id: string) {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('legal_questions')
        .select(`
          id,
          question,
          ai_answer,
          document_id,
          created_at,
          documents (
            document_name
          )
        `)
        .eq('user_id', id)
        .order('created_at', { ascending: true })
        .limit(50);

      if (error) {
        console.error('Error fetching question history:', error);
        // If table doesn't exist yet, just continue with empty messages
        setMessages([]);
        return;
      }

      const formattedMessages: Message[] = [];
      (data || []).forEach((q: any) => {
        // User message
        formattedMessages.push({
          id: `${q.id}-user`,
          type: 'user',
          content: q.question,
          timestamp: new Date(q.created_at),
          document_id: q.document_id || undefined,
          document_name: q.documents?.document_name,
        });

        // AI response
        if (q.ai_answer) {
          formattedMessages.push({
            id: `${q.id}-ai`,
            type: 'ai',
            content: q.ai_answer,
            timestamp: new Date(q.created_at),
          });
        }
      });

      setMessages(formattedMessages);
    } catch (error) {
      console.error('Error fetching question history:', error);
    } finally {
      setIsLoading(false);
    }
  }

  async function fetchDocuments(id: string) {
    try {
      const { data, error } = await supabase
        .from('documents')
        .select('id, document_name, document_type, created_at')
        .eq('uploaded_by', id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching documents:', error.message || error);
        setDocuments([]);
        return;
      }
      setDocuments(data || []);
    } catch (error: any) {
      console.error('Error fetching documents:', error?.message || error);
      setDocuments([]);
    }
  }

  async function handleSendMessage() {
    if (!inputMessage.trim() || isSending) return;

    const userMessage = inputMessage.trim();
    setInputMessage('');
    setIsSending(true);

    // Add user message to UI immediately
    const tempUserMessage: Message = {
      id: `temp-${Date.now()}`,
      type: 'user',
      content: userMessage,
      timestamp: new Date(),
      document_id: selectedDocument || undefined,
      document_name: selectedDocument 
        ? documents.find(d => d.id === selectedDocument)?.document_name 
        : undefined,
    };
    setMessages((prev) => [...prev, tempUserMessage]);

    try {
      // Save question to database
      const { data: questionData, error: questionError } = await supabase
        .from('legal_questions')
        .insert({
          user_id: userId,
          question: userMessage,
          document_id: selectedDocument,
          session_id: sessionId,
        })
        .select()
        .single();

      if (questionError) throw questionError;

      // Simulate AI processing (replace with actual RAG implementation)
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Generate AI response (this is a simulation - replace with actual AI service)
      const aiResponse = await generateAIResponse(userMessage, selectedDocument);

      // Update question with AI answer
      const { error: updateError } = await supabase
        .from('legal_questions')
        .update({ ai_answer: aiResponse })
        .eq('id', questionData.id);

      if (updateError) throw updateError;

      // Add AI response to UI
      const aiMessage: Message = {
        id: `${questionData.id}-ai`,
        type: 'ai',
        content: aiResponse,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, aiMessage]);

      // Clear document selection
      setSelectedDocument(null);
      setShowDocumentPicker(false);
    } catch (error: any) {
      console.error('Error sending message:', error?.message || error);
      alert(`Failed to send message: ${error?.message || 'Please try again'}`);
      // Remove the temporary user message on error
      setMessages((prev) => prev.filter((m) => m.id !== tempUserMessage.id));
    } finally {
      setIsSending(false);
    }
  }

  async function generateAIResponse(question: string, documentId: string | null): Promise<string> {
    const lowerQuestion = question.toLowerCase();
    
    if (lowerQuestion.includes('ipc 26')) {
      return "IPC Section 32 states that words referring to acts also include illegal omissions, meaning failure to act can be treated as an offense under the Code.";
    }

    // This is a simulation. In production, replace with actual RAG-based AI service
    // that fetches relevant information from your legal database and past cases
    
    const responses = [
      `Based on legal precedents and current laws, ${question.toLowerCase()} typically involves several considerations:\n\n1. **Legal Framework**: The relevant statutes and regulations that apply to this matter.\n\n2. **Case Precedents**: Similar cases have established important principles that may affect your situation.\n\n3. **Recommended Action**: It's advisable to consult with a qualified lawyer for personalized guidance specific to your circumstances.\n\nWould you like me to connect you with a lawyer specialized in this area?`,
      
      `Regarding your question about ${question.toLowerCase()}, here's what I found:\n\n**Key Legal Points:**\n- This matter falls under specific legal provisions that require careful consideration.\n- Past judgments suggest that outcomes depend on the specific facts of each case.\n- Documentation and evidence play a crucial role in such matters.\n\n**Next Steps:**\n- Gather all relevant documents and evidence.\n- Consider consulting with a legal expert for a detailed analysis.\n- Review any applicable deadlines or time-sensitive requirements.\n\nWould you like me to help you find a lawyer who specializes in this area?`,
      
      `Thank you for your question. Based on my analysis:\n\n**Legal Context:**\n${documentId ? '- I\'ve reviewed the document you attached for context.\n' : ''}- This type of legal query involves multiple factors that need professional evaluation.\n- The law in this area has evolved with recent judicial interpretations.\n\n**General Guidance:**\n- Each case is unique and requires individual assessment.\n- Timing can be critical in legal matters.\n- Professional legal counsel is strongly recommended.\n\nIf you need more detailed advice, I can connect you with an experienced lawyer. Would you like me to do that?`,
    ];

    // Random selection for simulation
    return responses[Math.floor(Math.random() * responses.length)];
  }

  async function handleEscalateToLawyer() {
    if (!messages.length) {
      alert('Please ask a question first before requesting lawyer consultation.');
      return;
    }

    // Navigate to find lawyer page with context
    router.push('/client/lawyers?escalated=true');
  }

  function handleNewChat() {
    if (messages.length > 0) {
      const confirmNew = confirm('Start a new chat? Your current conversation will be cleared.');
      if (!confirmNew) return;
    }
    
    // Clear messages and reset state
    setMessages([]);
    setInputMessage('');
    setSelectedDocument(null);
    setShowDocumentPicker(false);
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar role="client" />
        <div className="flex-1 ml-64">
          <DashboardHeader userName={userName} />
          <div className="flex items-center justify-center h-[calc(100vh-80px)]">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role="client" />
      <div className="flex-1 ml-64 flex flex-col h-screen">
        <DashboardHeader userName={userName} />
      
      <div className="flex-1 flex flex-col bg-gray-50 overflow-hidden">
        {/* Chat Header */}
        <div className="bg-white border-b px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-black">Legal Assistant</h1>
              <p className="text-black text-sm">Ask any legal question and get instant AI-powered answers</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleNewChat}
                className="px-4 py-2 bg-white border-2 border-black text-black rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                New Chat
              </button>
              <button
                onClick={handleEscalateToLawyer}
                className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                Consult a Lawyer
              </button>
            </div>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="bg-white rounded-full p-6 mb-4 shadow-lg">
                <svg className="w-16 h-16 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold mb-2 text-black">How can I help you today?</h2>
              <p className="text-black mb-6 max-w-md">
                Ask me any legal question, clarify doubts, or get guidance on legal matters.
                I can help you understand laws, procedures, and your rights.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
                <button
                  onClick={() => setInputMessage("What are my rights as a tenant?")}
                  className="p-4 bg-white rounded-lg shadow hover:shadow-md transition-all text-left"
                >
                  <div className="font-semibold mb-1 text-black">Tenant Rights</div>
                  <div className="text-sm text-black">Learn about your rights and responsibilities</div>
                </button>
                <button
                  onClick={() => setInputMessage("How do I file a consumer complaint?")}
                  className="p-4 bg-white rounded-lg shadow hover:shadow-md transition-all text-left"
                >
                  <div className="font-semibold mb-1 text-black">Consumer Protection</div>
                  <div className="text-sm text-black">Get guidance on filing complaints</div>
                </button>
                <button
                  onClick={() => setInputMessage("What is the process for registering a property?")}
                  className="p-4 bg-white rounded-lg shadow hover:shadow-md transition-all text-left"
                >
                  <div className="font-semibold mb-1 text-black">Property Registration</div>
                  <div className="text-sm text-black">Understand the registration process</div>
                </button>
                <button
                  onClick={() => setInputMessage("How can I protect my intellectual property?")}
                  className="p-4 bg-white rounded-lg shadow hover:shadow-md transition-all text-left"
                >
                  <div className="font-semibold mb-1 text-black">IP Protection</div>
                  <div className="text-sm text-black">Learn about patents, trademarks, and copyrights</div>
                </button>
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-3xl rounded-lg px-4 py-3 ${
                    message.type === 'user'
                      ? 'bg-black text-white'
                      : 'bg-white text-black shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {message.type === 'ai' && (
                      <div className="flex-shrink-0 w-8 h-8 bg-black rounded-full flex items-center justify-center">
                        <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                        </svg>
                      </div>
                    )}
                    <div className="flex-1">
                      {message.document_name && (
                        <div className="mb-2 text-xs opacity-75 flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                          </svg>
                          {message.document_name}
                        </div>
                      )}
                      <div className={`prose prose-sm max-w-none whitespace-pre-wrap ${message.type === 'user' ? 'text-white' : 'text-black'}`}>
                        {message.content}
                      </div>
                      <div className={`text-xs mt-2 ${message.type === 'user' ? 'text-gray-300' : 'text-black'}`}>
                        {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="bg-white border-t px-6 py-4">
          {/* Document Picker */}
          {showDocumentPicker && (
            <div className="mb-4 p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-black">Attach a document for context</h3>
                <button
                  onClick={() => {
                    setShowDocumentPicker(false);
                    setSelectedDocument(null);
                  }}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              {documents.length === 0 ? (
                <p className="text-sm text-black">
                  No documents available.{' '}
                  <button
                    onClick={() => router.push('/client/upload')}
                    className="text-black font-semibold hover:underline"
                  >
                    Upload a document
                  </button>
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {documents.map((doc) => (
                    <button
                      key={doc.id}
                      onClick={() => {
                        setSelectedDocument(doc.id);
                        setShowDocumentPicker(false);
                      }}
                      className={`w-full p-3 rounded-lg text-left transition-colors ${
                        selectedDocument === doc.id
                          ? 'bg-black text-white'
                          : 'bg-white hover:bg-gray-100 text-black'
                      }`}
                    >
                      <div className="font-medium">{doc.document_name}</div>
                      <div className={`text-xs ${selectedDocument === doc.id ? 'text-gray-300' : 'text-black'}`}>
                        {doc.document_type} • {new Date(doc.created_at).toLocaleDateString()}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Selected Document Badge */}
          {selectedDocument && !showDocumentPicker && (
            <div className="mb-3 flex items-center gap-2">
              <div className="flex items-center gap-2 bg-gray-100 px-3 py-1.5 rounded-full text-sm text-black">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
                <span className="font-medium">
                  {documents.find(d => d.id === selectedDocument)?.document_name}
                </span>
                <button
                  onClick={() => setSelectedDocument(null)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* Input Box */}
          <div className="flex items-end gap-3">
            <button
              onClick={() => setShowDocumentPicker(!showDocumentPicker)}
              className="flex-shrink-0 p-3 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              title="Attach document"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
            </button>

            <div className="flex-1 relative">
              <textarea
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask your legal question here..."
                className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-black text-black bg-white placeholder:text-gray-500"
                rows={1}
                style={{ minHeight: '48px', maxHeight: '120px', color: '#000000' }}
                disabled={isSending}
              />
            </div>

            <button
              onClick={handleSendMessage}
              disabled={!inputMessage.trim() || isSending}
              className="flex-shrink-0 p-3 bg-black text-white rounded-lg hover:bg-gray-800 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
            >
              {isSending ? (
                <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              )}
            </button>
          </div>

          <p className="text-xs text-black mt-2">
            Press Enter to send • Shift + Enter for new line
          </p>
        </div>
      </div>
    </div>
    </div>
  );
}
