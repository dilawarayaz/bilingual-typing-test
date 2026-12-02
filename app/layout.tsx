import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TypeSprint — Bilingual Typing Speed Test (English + اردو)",
  description:
    "Test your typing speed in English and Urdu. Live WPM, accuracy, consistency score, timed and word modes, and your personal best history — free, no sign-up.",
  keywords: [
    "typing speed test",
    "typing test",
    "urdu typing test",
    "english typing test",
    "wpm test",
    "bilingual typing test",
    "typing speed",
  ],
  openGraph: {
    title: "TypeSprint — Bilingual Typing Speed Test (English + اردو)",
    description:
      "How fast can you type — in English and in Urdu? Live WPM, accuracy and consistency, with timed and word modes.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
