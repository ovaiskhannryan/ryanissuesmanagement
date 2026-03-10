import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UserProvider } from "@/components/providers/UserProvider";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "IssueIQ - Issues Management Platform",
  description: "AI-native issues management platform for professional services",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans antialiased bg-gray-50`}>
        <UserProvider>
          <TooltipProvider>
            <div className="flex min-h-screen">
              {/* Sidebar */}
              <Sidebar />

              {/* Main Content */}
              <div className="flex-1 ml-64">
                <Header />
                <main className="p-6">
                  {children}
                </main>
              </div>
            </div>
          </TooltipProvider>
        </UserProvider>
      </body>
    </html>
  );
}
