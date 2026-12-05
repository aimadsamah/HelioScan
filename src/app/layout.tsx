import "./globals.css";
import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
const font = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-sans" });
export const metadata: Metadata = { title: "HelioScan — PV thermal image analysis", description: "Gemini-powered interpretation of photovoltaic thermal images." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`dark ${font.variable}`}><body>{children}</body></html>;
}
