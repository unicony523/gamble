import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import "./globals.css";

const pressStart2P = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-press-start",
});

export const metadata: Metadata = {
  title: "도박 빚 갚는 5x5 슬롯머신",
  description: "레트로 픽셀 아케이드 5x5 시너지 슬롯머신 게임",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${pressStart2P.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#1A110C] text-[#F5EFE6] flex flex-col selection:bg-[#FACC15] selection:text-[#1A110C]">
        {children}
      </body>
    </html>
  );
}
