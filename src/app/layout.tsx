import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NavegacionPrincipal } from "@/componentes/estructura/NavegacionPrincipal";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FollowUP · Monitoreo de equipos",
  description: "Dashboard global de FollowUP: estado de comunicación y recursos de los equipos monitoreados.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <NavegacionPrincipal />
        {children}
      </body>
    </html>
  );
}
