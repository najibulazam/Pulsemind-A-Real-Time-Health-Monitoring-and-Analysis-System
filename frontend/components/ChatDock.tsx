"use client";

import { useState } from "react";
import { MessageCircle, ChevronDown } from "lucide-react";
import ChatPanel from "@/components/ChatPanel";

export default function ChatDock() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {/* ডেস্কটপ: স্থায়ী সাইডবার */}
      <div className="hidden lg:block lg:w-96 flex-shrink-0 h-full min-h-0">
        <ChatPanel />
      </div>

      {/* মোবাইল: ফ্লোটিং চ্যাট বাটন */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Open chat"
          className="lg:hidden fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-950/50 flex items-center justify-center active:scale-95 transition-transform"
        >
          <MessageCircle className="w-6 h-6" />
        </button>
      )}

      {/* মোবাইল: বটম-শিট চ্যাট ড্রয়ার */}
      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-[60] flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setIsOpen(false)}
          />
          <div className="relative h-[85vh] flex flex-col bg-base-200 rounded-t-2xl overflow-hidden border-t border-emerald-500/20 shadow-2xl animate-slide-up">
            <div className="flex items-center justify-center py-2 border-b border-base-300 flex-shrink-0 relative">
              <span className="w-10 h-1 rounded-full bg-base-content/20" />
              <button
                onClick={() => setIsOpen(false)}
                aria-label="Minimize chat"
                className="absolute right-2 top-1 btn btn-ghost btn-xs btn-circle"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <ChatPanel />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
