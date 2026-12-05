import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { DatasetBanner } from "@/components/scout/dataset-banner";
import { SiteHeader } from "@/components/site-header";
import { MetaProvider } from "@/lib/scout/use-meta";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI 스카우팅 — 고교 투수 추천 자동화",
  description: "스카우터가 문장으로 등록한 조건에 맞는 고교 투수를 공식 기록과 영상 분석으로 찾아 추천하고, 새 데이터가 들어오면 다시 찾아 메일로 보내 줍니다.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <MetaProvider>
          <SiteHeader />
          <DatasetBanner />
          {children}
        </MetaProvider>
      </body>
    </html>
  );
}
