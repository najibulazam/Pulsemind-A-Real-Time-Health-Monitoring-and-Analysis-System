import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase";

export interface LiveReading {
  value: number;
  esp_millis: number;
  received_at: string;
}

type ConnectionStatus = "connecting" | "connected" | "disconnected";

/**
 * ব্যাকএন্ডের কাস্টম WebSocket-এর বদলে সরাসরি Firestore-এর
 * readings_buffer/current ডকুমেন্ট onSnapshot দিয়ে শোনে (Vercel
 * serverless persistent WebSocket সাপোর্ট করে না বলে)।
 */
export function useEcgSocket() {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [readings, setReadings] = useState<LiveReading[]>([]);

  useEffect(() => {
    const ref = doc(firestoreDb, "readings_buffer", "current");
    const unsubscribe = onSnapshot(
      ref,
      (snapshot) => {
        setStatus("connected");
        const data = snapshot.data();
        setReadings((data?.samples as LiveReading[]) || []);
      },
      () => setStatus("disconnected")
    );
    return () => unsubscribe();
  }, []);

  // পুরনো seed-based API-র সাথে সামঞ্জস্যের জন্য রাখা হয়েছে (no-op) —
  // Firestore listener প্রথম কলেই বর্তমান বাফার নিয়ে আসে, আলাদা seed দরকার নেই।
  const seedReadings = () => {};

  return { status, readings, seedReadings };
}
