import type { Metadata } from "next";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { DetectiveProvider } from "@/components/providers/detective-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Lost & Found Detective | AI Campus Recovery Platform",
  description:
    "Intelligently match lost and found belongings using multimodal image analysis, descriptions, locations, and timestamps.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <DetectiveProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </DetectiveProvider>
      </body>
    </html>
  );
}
