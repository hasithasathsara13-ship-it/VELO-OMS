"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
  X,
  Volume2,
  VolumeX,
  PlusCircle,
  Loader2,
  Command,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, todaySLISO } from "@/lib/format";

interface CopilotCard {
  type: string;
  title: string;
  metrics?: { label: string; value: string; tone?: "positive" | "negative" | "neutral" | "warning" }[];
  rows?: { primary: string; secondary: string; badge?: string; right?: string }[];
  draftOrderPayload?: {
    customerName: string;
    customerPhone: string;
    city: string;
    address: string;
    productName: string;
    quantity: number;
    unitPrice: number;
  };
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  cards?: CopilotCard[];
}

const SAMPLE_PROMPTS = [
  { label: "මෙම මාසයේ ශුද්ධ ලාභය කීයද?", lang: "Sinhala" },
  { label: "Me mase net profit eka keeyada?", lang: "Singlish" },
  { label: "Ada wadima sale wechcha item eka mokakda?", lang: "Singlish" },
  { label: "Out of stock saha expire wenna lagai monawada?", lang: "Singlish" },
  { label: "Dawas 5ta wada parana pending deliveries keeyak thiyenawada?", lang: "Singlish" },
];

type SpeechRecogCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function VeloBrainCopilot() {
  const {
    copilotOpen,
    setCopilotOpen,
    orders,
    products,
    customers,
    expenses,
    otherIncome,
    addOrder,
    activeBranchId,
  } = useOMS();

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceLang, setVoiceLang] = useState<"si-LK" | "en-LK" | "ta-LK">("si-LK");
  const [voiceName, setVoiceName] = useState<"Sulafat" | "Aoede" | "Puck">("Sulafat");
  const [speakReplies, setSpeakReplies] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "ආයුබෝවන්! මම වෙලෝ බ්‍රේන්. මේ මාසේ ලාභය, වැඩියෙන්ම විකුණුන බඩු, ස්ටොක් ඉවර වෙච්ච අයිතම්, නැත්නම් පරක්කු වෙච්ච ඩිලිවරි ගැන ඕනෑම දෙයක් සිංහලෙන් අහන්න!",
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const recogRef = useRef<InstanceType<SpeechRecogCtor> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  };

  const speakText = async (text: string, msgId: string, force = false) => {
    if ((!speakReplies && !force) || typeof window === "undefined") return;
    stopAudio();
    setSpeakingId(msgId);

    try {
      // Primary: Gemini 3.8 Flash Native TTS (natural spoken Sinhala, Tamil & English)
      const res = await fetch("/api/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang: voiceLang, voice: voiceName }),
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setSpeakingId(null);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          setSpeakingId(null);
        };
        await audio.play();
        return;
      }
    } catch {
      // Fallback below
    }

    // Fallback: Web Speech API
    try {
      if ("speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = voiceLang;
        utter.rate = 1.0;
        utter.onend = () => setSpeakingId(null);
        utter.onerror = () => setSpeakingId(null);
        window.speechSynthesis.speak(utter);
        return;
      }
    } catch {
      // ignore
    }
    setSpeakingId(null);
  };

  const sendMessage = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || loading) return;

    stopAudio();
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: query }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query,
          lang: voiceLang,
          snapshot: { orders, products, customers, expenses, otherIncome },
        }),
      });
      const data = await res.json();
      const reply = data.reply || "Done! Here are your live Velo OMS insights.";
      const replyId = `a-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        { id: replyId, role: "assistant", text: reply, cards: data.cards || [] },
      ]);
      void speakText(reply, replyId);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, role: "assistant", text: "Could not reach Velo Brain API. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    if (typeof window === "undefined") return;
    if (listening && recogRef.current) {
      recogRef.current.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecogCtor;
      webkitSpeechRecognition?: SpeechRecogCtor;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          id: `v-${Date.now()}`,
          role: "assistant",
          text: "Browser Web Speech API is unavailable here. Type your Sinhala, Singlish, Tamil, or English query below.",
        },
      ]);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = voiceLang;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput(transcript);
        void sendMessage(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recogRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleSaveDraftFromAI = (payload: NonNullable<CopilotCard["draftOrderPayload"]>) => {
    const prod = products.find((p) => p.name === payload.productName) || products[0];
    const variant = prod.variants[0];
    const subtotal = payload.quantity * payload.unitPrice;
    addOrder({
      branchId: activeBranchId === "all" ? "br-main" : activeBranchId,
      customerId: `cust-ai-${Date.now()}`,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      deliveryAddress: payload.address,
      city: payload.city,
      district: payload.city,
      orderDate: new Date().toISOString(),
      deliveryDate: todaySLISO(),
      subtotal,
      deliveryFee: 350,
      discount: 0,
      total: subtotal + 350,
      productCost: payload.quantity * (variant?.costPrice || 1000),
      paymentStatus: "Pending",
      paidAmount: 0,
      paymentMethod: "COD",
      status: "New",
      source: "Velo AI",
      priority: false,
      isDraft: true,
      handler: "Velo Brain AI",
      courierPartner: "Domex",
      trackingNo: "",
      contactAttempts: 0,
      comments: [],
      notes: "Created via Velo Brain Voice/Text Copilot",
      items: [
        {
          id: `oi-ai-${Date.now()}`,
          productId: prod.id,
          variantId: variant.id,
          sku: variant.sku,
          productName: prod.name,
          variantName: variant.name,
          quantity: payload.quantity,
          unitPrice: payload.unitPrice,
          unitCost: variant.costPrice,
          total: subtotal,
        },
      ],
    });
  };

  return (
    <>
      {/* Floating bottom-right trigger pill */}
      {!copilotOpen && (
        <button
          onClick={() => setCopilotOpen(true)}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 bg-[#0F172A] hover:bg-[#1E293B] text-white pl-4 pr-5 py-3 rounded-full shadow-xl border border-[#1E293B] transition-all cursor-pointer group"
        >
          <span className="h-7 w-7 rounded-full bg-[#2563EB] flex items-center justify-center shadow-inner">
            <Sparkles className="w-4 h-4 text-white" />
          </span>
          <div className="text-left">
            <div className="text-sm font-semibold leading-tight">Velo Brain</div>
            <div className="text-[10px] text-[#CBD5E1] flex items-center gap-1">
              <Command className="w-2.5 h-2.5" /> K • Voice & AI
            </div>
          </div>
        </button>
      )}

      {/* Persistent Slide-Over / Floating Panel */}
      {copilotOpen && (
        <div className="fixed bottom-5 right-5 z-50 w-[430px] max-w-[calc(100vw-2rem)] h-[640px] max-h-[calc(100vh-3rem)] bg-[#0F172A] text-[#F8FAFC] rounded-[24px] border border-[#1E293B] shadow-2xl flex flex-col overflow-hidden">
          {/* Dark Espresso Header matching screenshot's dark spotlight card */}
          <div className="px-5 py-4 border-b border-[#1E293B] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-[#2563EB] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Velo Brain Copilot</h3>
                <p className="text-[11px] text-[#94A3B8]">Sinhala • Singlish • Tamil • English</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as "si-LK" | "en-LK" | "ta-LK")}
                className="bg-[#131C31] text-[#E2E8F0] text-[11px] rounded-full px-2.5 py-1 border border-[#24324D] focus:outline-none"
                title="Voice Language"
              >
                <option value="si-LK">සිංහල (LK)</option>
                <option value="en-LK">English / Singlish</option>
                <option value="ta-LK">தமிழ் (LK)</option>
              </select>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value as "Sulafat" | "Aoede" | "Puck")}
                className="bg-[#131C31] text-[#E2E8F0] text-[11px] rounded-full px-2 py-1 border border-[#24324D] focus:outline-none"
                title="Voice Persona"
              >
                <option value="Sulafat">Warm</option>
                <option value="Aoede">Bright</option>
                <option value="Puck">Male</option>
              </select>
              <button
                onClick={() => {
                  if (speakReplies) stopAudio();
                  setSpeakReplies((s) => !s);
                }}
                className="p-1.5 rounded-full bg-[#131C31] text-[#CBD5E1] hover:text-white cursor-pointer"
                title={speakReplies ? "Mute voice reply" : "Speak replies"}
              >
                {speakReplies ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => {
                  stopAudio();
                  setCopilotOpen(false);
                }}
                className="p-1.5 rounded-full bg-[#131C31] text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Conversation Stream */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
            {messages.map((msg) => (
              <div key={msg.id} className={cn("flex flex-col gap-2", msg.role === "user" ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[88%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed",
                    msg.role === "user"
                      ? "bg-[#2563EB] text-white rounded-br-sm"
                      : "bg-[#131C31] text-[#F1F5F9] border border-[#24324D] rounded-bl-sm"
                  )}
                >
                  <div>{msg.text}</div>
                  {msg.role === "assistant" && (
                    <div className="mt-2 pt-1.5 border-t border-[#24324D]/80 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          speakingId === msg.id ? stopAudio() : void speakText(msg.text, msg.id, true)
                        }
                        className="inline-flex items-center gap-1.5 text-[11px] text-[#60A5FA] hover:text-white transition-colors cursor-pointer"
                      >
                        <Volume2 className={cn("w-3 h-3", speakingId === msg.id && "animate-pulse")} />
                        {speakingId === msg.id ? "Speaking (Click to stop)" : "Play voice"}
                      </button>
                    </div>
                  )}
                </div>

                {msg.cards?.map((card, idx) => (
                  <div
                    key={idx}
                    className="w-full bg-[#0F172A] border border-[#24324D] rounded-2xl p-3.5 space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-[#60A5FA] uppercase tracking-wider">
                      {card.title}
                    </div>
                    {card.metrics && (
                      <div className="grid grid-cols-2 gap-2">
                        {card.metrics.map((m, i) => (
                          <div key={i} className="bg-[#0F172A] rounded-xl p-2.5 border border-[#1E293B]">
                            <div className="text-[10px] text-[#94A3B8]">{m.label}</div>
                            <div
                              className={cn(
                                "text-xs font-semibold mt-0.5 tabular-nums",
                                m.tone === "positive" && "text-[#34D399]",
                                m.tone === "negative" && "text-[#F07A6B]",
                                !m.tone || m.tone === "neutral" ? "text-white" : ""
                              )}
                            >
                              {m.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {card.rows && (
                      <div className="space-y-1.5">
                        {card.rows.slice(0, 6).map((r, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between gap-2 bg-[#0F172A] rounded-xl px-3 py-2 border border-[#1E293B]"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-white truncate">{r.primary}</div>
                              <div className="text-[11px] text-[#94A3B8] truncate">{r.secondary}</div>
                            </div>
                            <div className="text-right shrink-0">
                              {r.right && <div className="text-xs font-semibold text-[#60A5FA] tabular-nums">{r.right}</div>}
                              {r.badge && (
                                <span className="inline-block text-[10px] px-2 py-0.5 rounded-full bg-[#1E293B] text-[#E2E8F0]">
                                  {r.badge}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {card.draftOrderPayload && (
                      <button
                        onClick={() => handleSaveDraftFromAI(card.draftOrderPayload!)}
                        className="w-full py-2 rounded-full bg-white text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Save to Draft Orders
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#94A3B8] px-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                Querying live Velo OMS database...
              </div>
            )}
          </div>

          {/* Quick Trilingual Prompts */}
          <div className="px-4 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
            {SAMPLE_PROMPTS.map((p, i) => (
              <button
                key={i}
                onClick={() => void sendMessage(p.label)}
                className="shrink-0 text-[11px] bg-[#131C31] hover:bg-[#1E293B] text-[#E2E8F0] border border-[#24324D] rounded-full px-3 py-1 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Voice + Text Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-3.5 border-t border-[#1E293B] flex items-center gap-2 bg-[#0B1120]"
          >
            <button
              type="button"
              onClick={toggleVoice}
              className={cn(
                "h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer",
                listening
                  ? "bg-[#2563EB] text-white animate-pulse shadow-lg shadow-[#2563EB]/40"
                  : "bg-[#131C31] text-[#E2E8F0] hover:bg-[#24324D]"
              )}
              title={listening ? "Stop voice input" : "Speak in Sinhala / Singlish / Tamil / English"}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? "Listening..." : "Ask Velo Brain or paste WhatsApp order..."}
              className="flex-1 bg-[#131C31] text-white placeholder:text-[#94A3B8] text-xs rounded-full px-4 py-2.5 border border-[#24324D] focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="h-10 w-10 rounded-full bg-white text-[#0F172A] hover:bg-[#EFF6FF] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
