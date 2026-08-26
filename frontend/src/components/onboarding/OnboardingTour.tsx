import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuthStore } from "@/store/authStore";
import { authApi } from "@/api/endpoints";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Sparkles, ArrowRight, User } from "lucide-react";

export function OnboardingTour() {
  const { user, setAuth, token } = useAuthStore();
  const [hasSeenTour, setHasSeenTour] = useState(() => localStorage.getItem("hasSeenTour") === "true");
  const [step, setStep] = useState(0); // 0 = Name prompt, 1 = Resume, 2 = Dashboard
  const [name, setName] = useState(user?.full_name?.split(" ")[0] || "");
  const [loading, setLoading] = useState(false);
  const [targetBounds, setTargetBounds] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  // If tour is completed or not logged in, don't render anything
  if (hasSeenTour || !user) return null;

  const targetId = step === 1 ? "nav-resume" : step === 2 ? "nav-dashboard" : "";

  useEffect(() => {
    if (!targetId) {
      setTargetBounds(null);
      return;
    }

    let intervalId: any;
    let attempts = 0;

    const pollBounds = () => {
      const el = document.getElementById(targetId);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setTargetBounds({
            x: rect.x - 8,
            y: rect.y - 8,
            width: rect.width + 16,
            height: rect.height + 16,
          });
          clearInterval(intervalId);
          return true;
        }
      }
      return false;
    };

    if (!pollBounds()) {
      intervalId = setInterval(() => {
        attempts++;
        if (pollBounds() || attempts > 20) { // 1 second max polling
          clearInterval(intervalId);
        }
      }, 50);
    }

    const onResize = () => pollBounds();
    window.addEventListener("resize", onResize);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener("resize", onResize);
    };
  }, [targetId]);

  const handleSaveName = async () => {
    if (!name.trim()) return;
    setLoading(true);
    try {
      if (token) {
        const { data } = await authApi.updateProfile({ full_name: name });
        setAuth(token, data);
      }
      setStep(1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const finishTour = () => {
    localStorage.setItem("hasSeenTour", "true");
    setHasSeenTour(true);
  };

  return (
    <div className="fixed inset-0 z-[9999]">
      {/* Background Dimming & Spotlight Mask */}
      <svg className="absolute inset-0 h-full w-full pointer-events-none">
        <defs>
          <mask id="spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetBounds && (
              <motion.rect
                initial={false}
                animate={{
                  x: targetBounds.x,
                  y: targetBounds.y,
                  width: targetBounds.width,
                  height: targetBounds.height,
                  rx: 12,
                }}
                fill="black"
                transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(0, 0, 0, 0.75)"
          mask="url(#spotlight-mask)"
          className="backdrop-blur-[3px]"
        />
      </svg>

      {/* Interactive Popups */}
      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div
            key="step-0"
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -20 }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm pointer-events-auto"
          >
            <div className="rounded-2xl border border-white/10 bg-base-900/90 p-8 shadow-2xl backdrop-blur-xl">
              <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-500/10">
                <Sparkles className="h-6 w-6 text-accent-400" />
              </div>
              <h2 className="mb-2 text-center font-display text-2xl font-bold text-white tracking-tight">
                Welcome to InterviewOS!
              </h2>
              <p className="mb-6 text-center text-sm text-white/50 leading-relaxed">
                Before we start your trial interview, what would you like us to call you?
              </p>
              
              <div className="flex flex-col gap-4">
                <Input
                  autoFocus
                  placeholder="e.g. Karthik"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveName();
                  }}
                  icon={<User className="h-4 w-4" />}
                  id="onboarding-name"
                />
                <Button 
                  onClick={handleSaveName} 
                  loading={loading} 
                  disabled={!name.trim()}
                  className="w-full gap-2"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </motion.div>
        )}

        {step === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className={`absolute w-[300px] pointer-events-auto ${
              !targetBounds ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : ""
            }`}
            style={
              targetBounds
                ? {
                    top: targetBounds.y + targetBounds.height + 16,
                    left: Math.max(16, targetBounds.x - 100),
                  }
                : {}
            }
          >
            <div className="rounded-xl border border-accent-500/30 bg-base-900 p-5 shadow-2xl relative">
              {targetBounds && (
                <div className="absolute -top-2 left-[110px] h-4 w-4 rotate-45 border-l border-t border-accent-500/30 bg-base-900" />
              )}
              
              <h3 className="mb-2 font-semibold text-white">1. Upload your resume</h3>
              <p className="mb-5 text-sm text-white/60 leading-relaxed">
                We generate customized technical questions based specifically on your background and projects.
              </p>
              <div className="flex justify-between items-center">
                <span className="text-xs text-white/30 font-medium">Step 1 of 2</span>
                <Button size="sm" onClick={() => setStep(2)}>
                  Got it
                </Button>
              </div>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className={`absolute w-[300px] pointer-events-auto ${
              !targetBounds ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : ""
            }`}
            style={
              targetBounds
                ? {
                    top: targetBounds.y + targetBounds.height + 16,
                    left: Math.max(16, targetBounds.x - 50),
                  }
                : {}
            }
          >
            <div className="rounded-xl border border-accent-500/30 bg-base-900 p-5 shadow-2xl relative">
              {targetBounds && (
                <div className="absolute -top-2 left-[60px] h-4 w-4 rotate-45 border-l border-t border-accent-500/30 bg-base-900" />
              )}
              
              <h3 className="mb-2 font-semibold text-white">2. Start your trial</h3>
              <p className="mb-5 text-sm text-white/60 leading-relaxed">
                Head to your dashboard to spin up a live adaptive technical interview whenever you're ready.
              </p>
              <div className="flex justify-between items-center">
                <span className="text-xs text-white/30 font-medium">Step 2 of 2</span>
                <Button size="sm" onClick={finishTour} className="bg-accent-500 hover:bg-accent-400 text-black border-none">
                  Let's go!
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
